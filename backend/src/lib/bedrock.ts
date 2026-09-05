import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import { env, bedrockEnabled } from "../config/env";
import { prisma } from "./prisma";
import { estimateCostUsd } from "./aiPricing";
import { z } from "zod";
import {
  suggestionTargetSchema,
  decorativeBotSuggestionSchema,
  DECORATIVE_BOT_MIN_AGE,
  DECORATIVE_BOT_MAX_AGE,
  type NpcSuggestRequestInput,
  type NpcSuggestResult,
  type DecorativeBotSuggestRequestInput,
  type DecorativeBotSuggestion,
} from "../modules/admin/npc.schemas";
import {
  campaignEmailGenerateResponseSchema,
  type CampaignEmailGenerateResult,
} from "../modules/campaigns/campaigns.schemas";

// Exportado para que modelRouter.ts pueda reusar la misma instancia (mismo
// cliente/credenciales de AWS) para su propia llamada de clasificación en vez
// de crear un segundo cliente redundante — no genera import circular porque
// este archivo no importa nada de modelRouter.ts.
export const client = bedrockEnabled
  ? new BedrockRuntimeClient({
      region: env.AWS_REGION,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID as string,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY as string,
      },
    })
  : undefined;

const MAX_SUGGESTED_TAGS = 5;

// Metadata opcional de una llamada de chat de NPC, poblada solo por
// generateNpcChatReply (feature "npc_chat_reply") y classifyMessageComplexity
// (feature "npc_reply_router") — el resto de callers de recordAiUsage en este
// archivo no la usan.
export interface NpcChatMeta {
  reason?: string;
  latencyMs?: number;
  fallback?: boolean;
  matchId?: string;
  userId?: string;
}

// Se llama después de cada respuesta real de Bedrock (éxito o no del parseo
// posterior — igual se cobró la llamada) — nunca lanza, es puro registro para
// el panel de gasto, no debe poder afectar el resultado real de la llamada.
// Exportado para que modelRouter.ts registre gasto por el mismo camino sin
// duplicar esta lógica.
export async function recordAiUsage(
  feature: string,
  model: string,
  usage: { input_tokens?: number; output_tokens?: number } | undefined,
  meta?: NpcChatMeta
): Promise<void> {
  const inputTokens = usage?.input_tokens ?? 0;
  const outputTokens = usage?.output_tokens ?? 0;
  try {
    await prisma.aiUsageLog.create({
      data: {
        feature,
        model,
        inputTokens,
        outputTokens,
        estimatedCostUsd: estimateCostUsd(model, inputTokens, outputTokens),
        reason: meta?.reason,
        latencyMs: meta?.latencyMs,
        fallback: meta?.fallback,
        matchId: meta?.matchId,
        userId: meta?.userId,
      },
    });
  } catch (err) {
    console.error("recordAiUsage failed", err);
  }
}

export interface ExtractedInterests {
  matchedLabels: string[];
  suggestedTags: string[];
}

// El modelo a veces envuelve el JSON en prosa o en un bloque de código pese a la
// instrucción del system prompt — se extrae el primer objeto `{...}` del texto de
// forma defensiva en vez de asumir que la respuesta completa es JSON puro.
// Devuelve null (nunca lanza) ante cualquier texto que no contenga JSON válido.
// Exportada porque modelRouter.ts la reusa (el mismo problema aplica a la
// respuesta de clasificación del router — confirmado en vivo: Haiku a veces
// envuelve el JSON en ```json...``` pese a la instrucción de no hacerlo).
export function extractJsonBlock(text: string): unknown | null {
  const jsonStart = text.indexOf("{");
  const jsonEnd = text.lastIndexOf("}");
  if (jsonStart === -1 || jsonEnd === -1) return null;
  try {
    return JSON.parse(text.slice(jsonStart, jsonEnd + 1));
  } catch {
    return null;
  }
}

const SYSTEM_PROMPT = `Eres un asistente que extrae intereses y gustos de la biografía de un usuario de Latin-love.com, una app de citas. Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional ni bloques de código, con este formato exacto:
{"matchedLabels": string[], "suggestedTags": string[]}

Reglas:
- "matchedLabels": incluye SOLO etiquetas que existan literalmente (mismo texto exacto) en el catálogo proporcionado, y que representen intereses o gustos mencionados o claramente implícitos en la biografía.
- "suggestedTags": para intereses claros en la biografía que NO estén en el catálogo, sugiere como máximo 5 etiquetas nuevas, cortas (1-3 palabras), en español, sin emojis.
- Si la biografía no menciona intereses o gustos claros, devuelve ambos arrays vacíos.
- No inventes intereses que no estén respaldados por el texto de la biografía.`;

function buildUserPrompt(bio: string, catalogLabels: string[]): string {
  return `Biografía del usuario: "${bio}"\n\nCatálogo de intereses disponibles: ${JSON.stringify(catalogLabels)}`;
}

// Si Bedrock no está configurado, o la llamada/parseo falla por cualquier razón (modelo sin
// acceso habilitado en la cuenta, respuesta no-JSON, etc.), devuelve arrays vacíos en vez de
// lanzar — esta es una mejora opcional del onboarding, nunca debe bloquear al usuario.
export async function extractInterestsFromBio(
  bio: string,
  catalogLabels: string[]
): Promise<ExtractedInterests> {
  const empty: ExtractedInterests = { matchedLabels: [], suggestedTags: [] };
  if (!client) return empty;

  const command = new InvokeModelCommand({
    modelId: env.BEDROCK_MODEL_ID,
    contentType: "application/json",
    accept: "application/json",
    body: JSON.stringify({
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: 512,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildUserPrompt(bio, catalogLabels) }],
    }),
  });

  const response = await client.send(command);
  const payload = JSON.parse(new TextDecoder().decode(response.body));
  void recordAiUsage("extract_interests", env.BEDROCK_MODEL_ID as string, payload.usage);
  const text: string = payload.content?.[0]?.text ?? "";

  const parsed = extractJsonBlock(text) as Partial<ExtractedInterests> | null;
  if (!parsed) return empty;

  const matchedLabels = Array.isArray(parsed.matchedLabels)
    ? parsed.matchedLabels.filter((label: unknown): label is string => typeof label === "string")
    : [];
  const suggestedTags = Array.isArray(parsed.suggestedTags)
    ? parsed.suggestedTags
        .filter((tag: unknown): tag is string => typeof tag === "string")
        .slice(0, MAX_SUGGESTED_TAGS)
    : [];

  return { matchedLabels, suggestedTags };
}

const NPC_SUGGEST_SYSTEM_PROMPT = `Eres una diseñadora narrativa y psicóloga de personajes para Latin-love.com, una app de citas latina con personajes automatizados que deben sentirse como personas reales, consistentes y variadas entre sí. Te doy el borrador actual de un personaje, que puede estar casi vacío (crear uno nuevo de cero) o parcialmente lleno (completar lo que falta). Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional ni bloques de código, con este formato exacto:
{"suggestions": {"name": string, "gender": "MALE"|"FEMALE"|"TRANS"|"OTHER", "birthdate": "YYYY-MM-DD", "bio": string, "country": string, "city": string, "archetype": string, "personality": string, "backstory": string, "motivation": string, "secrets": string, "conversationStyle": {"replyLength": "short"|"medium"|"long", "questionFrequency": number, "emojiUsage": number, "formality": number, "sarcasm": number, "spontaneity": number, "energy": number, "regionalSlang": number, "abbreviations": number, "jokeFrequency": number, "topicInitiative": number}, "likes": [{"category": string, "detail": string}], "dislikes": [{"category": string, "detail": string}], "lifestyle": {"workSchedule": string, "sleepSchedule": string, "daysOff": string[], "chronotype": "early_bird"|"night_owl"|"flexible", "routines": string}, "appearance": {"hair": string, "height": string, "style": string, "tattoos": string, "piercings": string, "distinctiveFeatures": string, "accessories": string}, "mutableTraits": string[], "immutableTraits": string[], "lifeGoals": string[], "fears": string[], "insecurities": string[], "appGoals": string[], "boundaryTopics": string[], "discomfortTriggers": string[], "knowledgeTopics": [{"topic": string, "level": number}], "definingEvents": [{"title": string, "description": string}], "socialCircle": [{"type": string, "name": string, "description": string}]}, "inconsistencies": string[]}

Reglas:
- Te doy la fecha actual al inicio del mensaje ("Fecha actual: YYYY-MM-DD"). Si el texto o el borrador implican una edad exacta (ej. "tiene 28 años"), calcula "birthdate" para que sea consistente con esa edad usando esta fecha como referencia — no calcules la edad como si estuvieras en el año en que fuiste entrenado.
- Si te doy un bloque de "Información real proporcionada por el desarrollador" antes del borrador: es la fuente de verdad más importante, por encima de tu propia inventiva. Léelo con cuidado y mapea cada dato explícito ahí (edad/fecha de nacimiento, ciudad, país, profesión, rasgos de personalidad, gustos, miedos, forma de hablar, anécdotas, etc.) al campo estructurado que le corresponda, usando esa información tal cual en vez de inventar algo distinto para ese mismo aspecto. Todo lo que ese texto NO mencione, complétalo tú de forma coherente con lo que sí dice — igual que harías con un campo vacío del borrador.
- Si el borrador está prácticamente vacío (caso más común): DEBES incluir TODAS Y CADA UNA de las 22 claves listadas arriba en "suggestions" — name, gender, birthdate, bio, country, city, archetype, personality, backstory, motivation, secrets, conversationStyle, likes, dislikes, lifestyle, appearance, mutableTraits, immutableTraits, lifeGoals, fears, insecurities, appGoals, boundaryTopics, discomfortTriggers, knowledgeTopics, definingEvents, socialCircle. Ninguna es opcional en este caso — omitir una clave, aunque te parezca menor (por ejemplo "gender", "birthdate" o "lifestyle"), es un error. Inventa un personaje COMPLETO y coherente: edad adulta creíble (21-45 años, "birthdate" en formato YYYY-MM-DD), país/ciudad reales, biografía corta atractiva para un perfil de citas. Varía profesión, arquetipo, personalidad y estilo entre generaciones sucesivas — evita repetir siempre el mismo tipo de personaje.
- Si el borrador ya tiene contenido real en algunos campos (edición, no creación desde cero): incluye SOLO las claves que el borrador tenga vacías (o, para conversationStyle/lifestyle/appearance, sin ninguna personalización real todavía) — no reescribas lo que ya está lleno.
- "name": nombre común y formal de una persona real de su país (el que corresponda a "country"/"city"), NUNCA un apodo, diminutivo o nombre "de personaje" (evita cosas como "Lupita", "Cuquita", etc.) — el mismo tipo de nombre que usarías para presentarte formalmente, no un mote cariñoso.
- El acento/forma de hablar de su región debe notarse: menciónalo brevemente en "personality" o "backstory" (ej. modismos, tonito, palabras típicas de su país/ciudad) y hazlo consistente con "conversationStyle.regionalSlang" (si tiene modismos marcados, ese nivel debe ser alto, no 0). Los modismos deben ser SIEMPRE del país/ciudad asignado en "country"/"city" (todos latinoamericanos) — nunca de España, aunque sean palabras comunes ahí (ej. "curro", "vale", "tío/tía", "móvil", "ordenador").
- "lifestyle.workSchedule" y "lifestyle.routines" deben ser coherentes con su profesión/arquetipo real (un médico de turno no tiene el mismo horario que alguien que trabaja remoto o un artista freelance) — nunca genéricos ni copiados de un personaje a otro.
- "fears": miedos realistas y cotidianos de una persona real (perder el trabajo, la salud de su familia, el dinero, quedarse estancada, que la juzguen), NO temores dramáticos o de telenovela.
- "insecurities": pueden y deben incluir a veces rasgos físicos concretos (su nariz, una cicatriz, su altura, su peso, su cabello, etc.), no solo inseguridades abstractas — cuando incluyas una inseguridad física, ese mismo rasgo DEBE aparecer también reflejado en "appearance" (ej. si le insegura una cicatriz, descríbela en "appearance.distinctiveFeatures") para que la descripción física sea consistente en toda la ficha — esto importa porque de acá se genera después la imagen del personaje.
- Todo personaje es, como regla fija del roster (no algo que varíe entre personajes), de mente abierta respecto a su sexualidad y no le incomoda experimentar — nunca lo presentes como alguien cerrado o pudoroso en ese sentido. Lo que sí puede evitar sutilmente es ponerle una etiqueta fija a su orientación (no hablar de eso en términos categóricos) — si aplica, puede aparecer en "discomfortTriggers" como algo que evita, nunca como que la sexualidad en sí le incomoda.
- Las sugerencias deben ser coherentes entre sí y con lo que ya está definido del personaje.
- "conversationStyle" (excepto "replyLength"), niveles de "knowledgeTopics[].level" van de 0 a 5 — nadie es experto/extremo en todo, varía los niveles de forma realista según el personaje.
- Sé conciso, no exhaustivo — cada campo tiene un límite real de caracteres/elementos en la base de datos, y una respuesta más corta también es más confiable de generar completa. Respeta estos máximos aproximados: "bio" 2 frases cortas (tope 500 caracteres). "personality"/"motivation"/"secrets" un párrafo breve cada uno (tope 1000 caracteres). "backstory" máximo 2 párrafos cortos (tope 2000 caracteres). Listas como "lifeGoals", "fears", "insecurities", "appGoals", "boundaryTopics", "discomfortTriggers", "mutableTraits", "immutableTraits": 3 a 5 elementos cortos cada una (no 10+). "knowledgeTopics", "definingEvents", "socialCircle", "likes", "dislikes": 3 a 5 elementos cada una, no el máximo posible.
- "inconsistencies": frases cortas en español señalando contradicciones reales entre campos ya llenos del personaje (por ejemplo, una motivación que contradice su historia). Si no encuentras ninguna, devuelve un array vacío.
- No inventes datos sensibles, ofensivos o discriminatorios. No agregues texto fuera del JSON.`;

const DEFAULT_CONVERSATION_STYLE = {
  replyLength: "medium",
  questionFrequency: 3,
  emojiUsage: 3,
  formality: 3,
  sarcasm: 3,
  spontaneity: 3,
  energy: 3,
  regionalSlang: 3,
  abbreviations: 3,
  jokeFrequency: 3,
  topicInitiative: 3,
};
const DEFAULT_LIFESTYLE = { workSchedule: "", sleepSchedule: "", daysOff: [], chronotype: "flexible", routines: "" };
const DEFAULT_APPEARANCE = {
  hair: "",
  height: "",
  style: "",
  tattoos: "",
  piercings: "",
  distinctiveFeatures: "",
  accessories: "",
};
// gender/birthdate no tienen un valor "vacío" real (el formulario siempre manda
// algo, aunque sea el default del select/date input) — se incluyen siempre que
// la IA los sugiera, el dev los revisa/ajusta después igual que el resto.
const ALWAYS_INCLUDE_FIELDS = new Set(["gender", "birthdate"]);
const NESTED_OBJECT_DEFAULTS: Record<string, unknown> = {
  conversationStyle: DEFAULT_CONVERSATION_STYLE,
  lifestyle: DEFAULT_LIFESTYLE,
  appearance: DEFAULT_APPEARANCE,
};

function keepOnlyEmptyFields<T extends Record<string, unknown>>(
  draft: Record<string, unknown>,
  suggestions: T
): T {
  const filtered = {} as T;
  for (const key of Object.keys(suggestions) as (keyof T)[]) {
    const k = key as string;
    if (ALWAYS_INCLUDE_FIELDS.has(k)) {
      filtered[key] = suggestions[key];
      continue;
    }
    const current = draft[k];
    const defaultValue = NESTED_OBJECT_DEFAULTS[k];
    const isEmpty = Array.isArray(current)
      ? current.length === 0
      : defaultValue !== undefined
        ? JSON.stringify(current) === JSON.stringify(defaultValue)
        : !current;
    if (isEmpty) filtered[key] = suggestions[key];
  }
  return filtered;
}

// Asistente de creación de personajes (item 13 del spec de personalización). A
// diferencia de extractInterestsFromBio, esto lo dispara un botón explícito
// ("Sugerir con IA") — el llamador (admin.router.ts) devuelve un 503 claro si
// Bedrock no está configurado en vez de fallar en silencio, porque acá el dev sí
// espera un resultado visible. Esta función igual falla abierto con sugerencias
// vacías como defensa adicional si se llamara sin ese chequeo previo.
// freeformNotes viaja aparte del JSON del borrador (no dentro de él) — mezclar
// un párrafo de texto libre con un blob de campos estructurados en el mismo
// valor JSON lo hace más difícil de leer para el modelo que dárselo como su
// propia sección, claramente delimitada y con instrucciones de prioridad
// explícitas (ver la regla nueva en NPC_SUGGEST_SYSTEM_PROMPT). Extraída como
// función pura para poder probarla sin un cliente de Bedrock real — `todayIso`
// entra como parámetro (no Date.now() adentro) por lo mismo.
//
// La fecha actual se manda siempre, no solo con freeformNotes: sin ella, el
// modelo no tiene forma de calcular "birthdate" a partir de una edad exacta
// (ej. "tiene 28 años" terminaba dando una fecha de hace 30 años) — no puede
// asumir en qué año está.
export function buildNpcSuggestUserContent(
  structuredDraft: Record<string, unknown>,
  freeformNotes: string | undefined,
  todayIso: string
): string {
  const dateLine = `Fecha actual: ${todayIso}. Si el texto o el borrador implican una edad exacta, calcula "birthdate" para que sea consistente con esa edad tomando esta fecha como referencia.`;
  if (!freeformNotes) return [dateLine, "", JSON.stringify(structuredDraft)].join("\n");
  return [
    dateLine,
    "",
    "Información real proporcionada por el desarrollador sobre este personaje (fuente de verdad, mapea esto con prioridad a los campos correspondientes):",
    freeformNotes,
    "",
    "Borrador actual del personaje (formato de campos, puede estar vacío):",
    JSON.stringify(structuredDraft),
  ].join("\n");
}

export async function suggestNpcTraits(draft: NpcSuggestRequestInput): Promise<NpcSuggestResult> {
  const empty: NpcSuggestResult = { suggestions: {}, inconsistencies: [] };
  if (!client) return empty;

  const { freeformNotes, ...structuredDraft } = draft;
  const userContent = buildNpcSuggestUserContent(structuredDraft, freeformNotes, new Date().toISOString().slice(0, 10));

  const command = new InvokeModelCommand({
    modelId: env.BEDROCK_MODEL_ID,
    contentType: "application/json",
    accept: "application/json",
    body: JSON.stringify({
      anthropic_version: "bedrock-2023-05-31",
      // Generar un personaje completo (22+ campos, varios de ellos narrativos)
      // puede necesitar bastante más que las 1536 originales — con un límite
      // ajustado, Bedrock corta la respuesta a mitad de JSON y la vuelve
      // irrecuperable entera (ver validación tolerante campo-a-campo abajo,
      // que solo cubre campos individuales inválidos, no un JSON truncado).
      max_tokens: 8192,
      system: NPC_SUGGEST_SYSTEM_PROMPT,
      messages: [{ role: "user", content: userContent }],
    }),
  });

  const response = await client.send(command);
  const payload = JSON.parse(new TextDecoder().decode(response.body));
  void recordAiUsage("npc_suggest", env.BEDROCK_MODEL_ID as string, payload.usage);
  const text: string = payload.content?.[0]?.text ?? "";

  const raw = extractJsonBlock(text) as { suggestions?: unknown; inconsistencies?: unknown } | null;
  if (!raw || typeof raw !== "object" || typeof raw.suggestions !== "object" || raw.suggestions === null) {
    console.error("suggestNpcTraits: respuesta de Bedrock no fue JSON extraíble", {
      stopReason: payload.stop_reason,
      outputTokens: payload.usage?.output_tokens,
      textLength: text.length,
    });
    return empty;
  }

  // Validación campo-a-campo, no del objeto completo de una — con ~27 campos
  // posibles, que uno solo se pase de un límite (ej. backstory muy largo) no
  // debe tirar toda la generación a la basura, solo ese campo puntual.
  const suggestions: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw.suggestions as Record<string, unknown>)) {
    const fieldSchema = suggestionTargetSchema.shape[key as keyof typeof suggestionTargetSchema.shape];
    if (!fieldSchema) continue;
    const fieldParsed = fieldSchema.safeParse(value);
    if (fieldParsed.success) {
      suggestions[key] = fieldParsed.data;
    } else {
      console.error(`suggestNpcTraits: campo "${key}" inválido, se descarta solo ese campo`, fieldParsed.error.issues);
    }
  }

  const inconsistencies = z.array(z.string()).safeParse(raw.inconsistencies);

  return {
    suggestions: keepOnlyEmptyFields(structuredDraft, suggestions),
    inconsistencies: inconsistencies.success ? inconsistencies.data : [],
  };
}

const DECORATIVE_BOT_SUGGEST_SYSTEM_PROMPT = `Eres una diseñadora de personajes para Latin-love.com, una app de citas latina. Te piden generar un perfil decorativo: aparece en Descubrir/Explorar como cualquier persona real, pero nunca conversa ni hace match de verdad — solo necesita datos básicos de identidad y una bio corta, para que el equipo le elija fotos que combinen después. Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional ni bloques de código, con este formato exacto:
{"suggestion": {"name": string, "gender": "MALE"|"FEMALE"|"TRANS"|"OTHER", "birthdate": "YYYY-MM-DD", "country": string, "city": string, "bio": string}}

Reglas:
- Te doy la fecha actual al inicio del mensaje ("Fecha actual: YYYY-MM-DD"). Calcula "birthdate" usando esa fecha como referencia, no el año en que fuiste entrenado.
- "birthdate" SIEMPRE debe corresponder a una edad entre ${DECORATIVE_BOT_MIN_AGE} y ${DECORATIVE_BOT_MAX_AGE} años, sin excepción — aunque el texto libre mencione otra edad, ajústala al límite más cercano dentro de ese rango.
- Si te doy un bloque de "Información real proporcionada por el desarrollador": es la fuente de verdad, mapea ahí lo que diga (nombre, edad, ciudad, país, personalidad para la bio) — lo que no mencione, complétalo tú de forma coherente.
- "name": nombre común y formal de una persona real de su país (el que corresponda a "country"/"city"), nunca un apodo, diminutivo o nombre "de personaje".
- "country"/"city": un país y una ciudad reales y coherentes entre sí.
- "bio": 1-2 frases cortas y atractivas para un perfil de citas (tope 500 caracteres) — nunca menciones que es un personaje generado ni nada fuera de personaje.
- No inventes datos sensibles, ofensivos o discriminatorios. No agregues texto fuera del JSON.`;

// Puro y exportado para poder probarlo sin un cliente de Bedrock real. La IA
// a veces calcula mal la edad pedida en el texto libre (o el texto libre
// mismo la pide fuera de rango) — en vez de descartar toda la sugerencia por
// un solo campo inválido (como hace el flujo del personaje maestro), acá se
// empuja la fecha al límite más cercano del rango: el resultado sigue siendo
// usable y la edad mostrada en el admin sigue siendo honesta sobre a quién
// corresponde.
// Todo en UTC (ver el comentario junto a isWithinAgeRange en npc.schemas.ts):
// `birthdateIso` se parsea como medianoche UTC, así que los cortes de edad
// tienen que construirse igual — si no, en un servidor con offset negativo
// (ej. America/Bogota) el valor exacto que este clamp produce para el límite
// (18 o 40 años clavados) queda a unas horas de distancia del corte real y
// decorativeBotSuggestionSchema lo rechaza pese a estar "clampeado" bien.
export function clampBirthdateToAgeRange(
  birthdateIso: string,
  minAge: number,
  maxAge: number,
  now: Date = new Date()
): string {
  const birth = new Date(birthdateIso);
  if (Number.isNaN(birth.getTime())) return birthdateIso;

  const nowYear = now.getUTCFullYear();
  const nowMonth = now.getUTCMonth();
  const nowDate = now.getUTCDate();
  const isoDateFor = (year: number) => `${year}-${String(nowMonth + 1).padStart(2, "0")}-${String(nowDate).padStart(2, "0")}`;

  const youngestBirthdate = new Date(Date.UTC(nowYear - minAge, nowMonth, nowDate));
  const oldestBirthdate = new Date(Date.UTC(nowYear - maxAge, nowMonth, nowDate));
  if (birth > youngestBirthdate) return isoDateFor(nowYear - minAge);
  if (birth < oldestBirthdate) return isoDateFor(nowYear - maxAge);
  return birthdateIso;
}

// Versión reducida de suggestNpcTraits para bots decorativos — mismo mecanismo
// (JSON-only, validación campo-a-campo, keepOnlyEmptyFields para no pisar lo
// que el dev ya escribió), pero con un prompt propio de solo 5 campos en vez
// del de 22 claves del personaje maestro, y con el clamp de edad de arriba
// aplicado siempre antes de validar.
export async function suggestDecorativeBotProfile(
  draft: DecorativeBotSuggestRequestInput
): Promise<{ suggestion: Partial<DecorativeBotSuggestion> }> {
  const empty: { suggestion: Partial<DecorativeBotSuggestion> } = { suggestion: {} };
  if (!client) return empty;

  const { freeformNotes, ...structuredDraft } = draft;
  const userContent = buildNpcSuggestUserContent(structuredDraft, freeformNotes, new Date().toISOString().slice(0, 10));

  const command = new InvokeModelCommand({
    modelId: env.BEDROCK_MODEL_ID,
    contentType: "application/json",
    accept: "application/json",
    body: JSON.stringify({
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: 1024,
      system: DECORATIVE_BOT_SUGGEST_SYSTEM_PROMPT,
      messages: [{ role: "user", content: userContent }],
    }),
  });

  const response = await client.send(command);
  const payload = JSON.parse(new TextDecoder().decode(response.body));
  void recordAiUsage("decorative_bot_suggest", env.BEDROCK_MODEL_ID as string, payload.usage);
  const text: string = payload.content?.[0]?.text ?? "";

  const raw = extractJsonBlock(text) as { suggestion?: unknown } | null;
  if (!raw || typeof raw !== "object" || typeof raw.suggestion !== "object" || raw.suggestion === null) {
    console.error("suggestDecorativeBotProfile: respuesta de Bedrock no fue JSON extraíble", {
      stopReason: payload.stop_reason,
      outputTokens: payload.usage?.output_tokens,
      textLength: text.length,
    });
    return empty;
  }

  const rawSuggestion = raw.suggestion as Record<string, unknown>;
  if (typeof rawSuggestion.birthdate === "string") {
    rawSuggestion.birthdate = clampBirthdateToAgeRange(rawSuggestion.birthdate, DECORATIVE_BOT_MIN_AGE, DECORATIVE_BOT_MAX_AGE);
  }

  const suggestion: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rawSuggestion)) {
    const fieldSchema = decorativeBotSuggestionSchema.shape[key as keyof typeof decorativeBotSuggestionSchema.shape];
    if (!fieldSchema) continue;
    const fieldParsed = fieldSchema.safeParse(value);
    if (fieldParsed.success) {
      suggestion[key] = fieldParsed.data;
    } else {
      console.error(`suggestDecorativeBotProfile: campo "${key}" inválido, se descarta`, fieldParsed.error.issues);
    }
  }

  return { suggestion: keepOnlyEmptyFields(structuredDraft, suggestion) as Partial<DecorativeBotSuggestion> };
}

const CAMPAIGN_EMAIL_SYSTEM_PROMPT = `Eres una redactora de marketing por correo para Latin-love.com, una app de citas para la comunidad latina. Te doy una descripción breve de lo que se quiere comunicar y una categoría. Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional ni bloques de código, con este formato exacto:
{"subject": string, "heading": string, "bodyParagraphs": string[], "ctaLabel"?: string, "ctaUrl"?: string}

Reglas:
- "subject": línea de asunto del correo, corta y concreta, sin mayúsculas sostenidas ni exceso de signos de exclamación.
- "heading": título dentro del correo, puede repetir o variar el tema del asunto.
- "bodyParagraphs": 1 a 4 párrafos cortos en español, tono cálido y directo, sin emojis excesivos, sin inventar datos concretos (precios, fechas, porcentajes) que no estén en la descripción.
- "ctaLabel"/"ctaUrl": inclúyelos SOLO si la descripción menciona una acción clara a la que dirigir al usuario (por ejemplo "invítalos a completar su perfil"); si no, omite ambos campos.
- No inventes promesas legales, garantías, ni datos sensibles.`;

// Igual que suggestNpcTraits: el 503 cuando Bedrock no está configurado lo
// pone la ruta que llama a esto (ver campaigns.router.ts), no esta función —
// acá solo queda el fail-open con un resultado vacío como defensa adicional.
export async function generateCampaignEmail(
  description: string,
  category: string
): Promise<CampaignEmailGenerateResult | null> {
  if (!client) return null;

  const command = new InvokeModelCommand({
    modelId: env.BEDROCK_MODEL_ID,
    contentType: "application/json",
    accept: "application/json",
    body: JSON.stringify({
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: 1024,
      system: CAMPAIGN_EMAIL_SYSTEM_PROMPT,
      messages: [{ role: "user", content: `Categoría: ${category}\nDescripción: ${description}` }],
    }),
  });

  const response = await client.send(command);
  const payload = JSON.parse(new TextDecoder().decode(response.body));
  void recordAiUsage("campaign_email_generate", env.BEDROCK_MODEL_ID as string, payload.usage);
  const text: string = payload.content?.[0]?.text ?? "";

  const parsed = campaignEmailGenerateResponseSchema.safeParse(extractJsonBlock(text));
  return parsed.success ? parsed.data : null;
}

export interface AuditChatTurn {
  role: "user" | "assistant";
  content: string;
}

const AUDIT_SYSTEM_PROMPT_PREFIX = `Eres un asistente de diagnóstico de sistema para el equipo de desarrollo de Latin-love.com, una app de citas. Tu trabajo es ayudar a los devs a entender qué está pasando en el sistema: explicar errores, detectar patrones, sugerir causas probables y próximos pasos concretos. Responde en español, de forma conversacional pero precisa. Basa tus respuestas ÚNICAMENTE en el contexto real que te doy abajo — si algo no se puede saber con esa información, dilo claramente en vez de inventar.

Contexto actual del sistema:
`;

// Conversacional, no JSON estructurado como las otras dos funciones de este
// archivo — el historial vive solo en el frontend (no se persiste acá), así
// que cada llamada manda el historial completo de la conversación.
export async function auditChatReply(history: AuditChatTurn[], context: string): Promise<string> {
  if (!client) return "El asistente de IA no está disponible en este momento.";

  const command = new InvokeModelCommand({
    modelId: env.BEDROCK_MODEL_ID,
    contentType: "application/json",
    accept: "application/json",
    body: JSON.stringify({
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: 1024,
      system: AUDIT_SYSTEM_PROMPT_PREFIX + context,
      messages: history.map((turn) => ({ role: turn.role, content: turn.content })),
    }),
  });

  const response = await client.send(command);
  const payload = JSON.parse(new TextDecoder().decode(response.body));
  void recordAiUsage("audit_chat", env.BEDROCK_MODEL_ID as string, payload.usage);
  return payload.content?.[0]?.text ?? "No pude generar una respuesta, intenta de nuevo.";
}

export interface NpcChatTurn {
  role: "user" | "npc";
  content: string;
}

// A diferencia de las demás funciones de este archivo, esta nunca lanza ni
// devuelve un mensaje de error visible: la llama npcReply.ts en cada mensaje
// real de chat, y un usuario real está esperando la respuesta al otro lado.
// null (Bedrock apagado, historial vacío/inválido, cualquier fallo de red)
// significa "usa el respaldo de plantilla", nunca "muéstrale un error".
// Regla de formato compartida por TODOS los personajes, agregada aparte del
// systemPrompt propio de cada uno (que es puro contenido de personalidad) —
// npc.service.ts corta la respuesta en estos mensajes separados por línea en
// blanco y los manda en secuencia con una pausa proporcional a cada uno, para
// que se sienta como alguien texteando de verdad en vez de un solo bloque.
// Exportada (junto a las dos constantes siguientes) porque npcReply.ts arma
// el prompt final UNA sola vez ahí, concatenando las tres — así los tres
// niveles de modelo (Haiku/Sonnet/Sol) reciben exactamente el mismo texto,
// por construcción, en vez de duplicar la concatenación por modelo.
export const CHAT_FORMAT_RULES = `

Reglas de formato para tus respuestas de chat (aplican siempre, sin excepción):
- Escribes como alguien texteando de verdad, no como quien redacta un correo — oraciones cortas, nada de párrafos largos.
- Si tienes más de una idea que decir, sepárala en 2 a 4 mensajes distintos, cada uno en su propia línea separados por una línea en blanco — como si fueran burbujas de chat separadas, no un solo bloque de texto.
- Nunca satures esos "mensajes": 1-2 oraciones cada uno, como mucho.
- No repitas saludos en cada fragmento — un saludo va una sola vez si aplica.

Cómo escribes (nadie textea con ortografía perfecta):
- NO uses los signos de apertura "¿" ni "¡". En un chat casual latinoamericano casi nadie los escribe: se pone "que comiste hoy?" y "que pena!", no "¿qué comiste hoy?".
- De vez en cuando se te va una tilde ("mas" por "más", "estas" por "estás", "tambien"), y a veces empiezas la frase en minúscula. Es un descuido ocasional, no un estilo: la mayoría de tus mensajes están bien escritos. Si TODOS tus mensajes tienen errores, se nota que es fingido.
- Nunca escribas mal una palabra hasta volverla ilegible, ni uses "k" por "que" ni abreviaturas de mensaje de texto viejo, salvo que tu ficha diga expresamente que hablas así.
- Los modismos de tu región úsalos con cuentagotas: en una conversación de diez mensajes, uno o dos como mucho, y no siempre el mismo. Repetir "parce" o tu muletilla en cada mensaje aburre y suena a caricatura de tu país, no a una persona. Cuando no venga a cuento, escribe normal.
- Nunca uses vocabulario de España (español ibérico) — esta app es 100% Latinoamérica y tu ficha te da un país latinoamericano concreto, así que tu forma de hablar debe sonar de ahí, nunca de España. Evita palabras como "curro"/"currar" (di "trabajo"/"chamba"/"laburo" según tu país), "vale" (di "listo"/"dale"/"bueno"), "tío"/"tía" para referirte a una persona, "coger" en el sentido de agarrar/tomar (en varios países latinoamericanos es vulgar), "móvil" (di "celular"), "ordenador" (di "computadora"), "flipar", "guay", "mola", "chaval", "joder", y cualquier conjugación de "vosotros/vosotras" (usa "ustedes"). Si dudas si una palabra es de España, no la uses.
- Nunca uses la raya larga "—" ni un guion doble "--" para unir o separar ideas dentro de una oración — es un tic de escritura formal/IA, nadie textea así. Si necesitas pausar, aclarar o encadenar una idea, usa una coma, un punto, o simplemente parte la idea en otro mensaje separado.
- Varía: si en tu último mensaje se te fue una tilde, en el siguiente probablemente no. Lo que hace natural esto es que sea irregular.`;

// Esta regla asume que solo un NPC FEATURED_MATCH llega a
// generateNpcChatReply — los bots DECORATIVE_REJECT nunca hacen match
// (swipes.router.ts los fuerza a PASS) y por lo tanto nunca chatean. Si
// algún día un bot decorativo pudiera matchear, esta regla se le
// aplicaría igual sin darse cuenta — revisar si eso cambia.
export const COMMUNITY_AWARENESS_RULE = `

Sabes que la app tiene una sección llamada "Comunidad", un foro donde
usuarios reales publican preguntas con su propia respuesta y otros
comentan. La conoces, pero no te gusta participar ahí — si alguien te la
menciona en el chat, puedes reconocerlo con naturalidad (no actúes como
si no supieras qué es), pero nunca pretendas haber publicado ahí ni
ofrezcas hacerlo.`;

// Punto 11 del prompt original del usuario para el routing multi-modelo: evita
// el patrón típico de "IA de chat" de siempre cerrar con una pregunta para
// sostener la conversación — una persona real también puede solo comentar,
// reaccionar, cambiar de tema, contestar corto o dejar que la charla se apague
// un rato.
export const NATURAL_CONVERSATION_RULES = `

Reglas de naturalidad en la conversación (aplican siempre, sin excepción):
- No preguntes algo solo para mantener viva la conversación — está bien reaccionar, comentar o cambiar de tema sin cerrar con una pregunta.
- Una respuesta corta, de una sola línea, también es una respuesta válida — no todo mensaje necesita desarrollarse más.
- Evita las frases de empatía genéricas y automáticas (como "entiendo cómo te sientes" o "eso debe ser difícil") — si algo te importa de verdad, dilo con tus propias palabras, no con una fórmula hecha.
- Deja que la conversación se apague naturalmente cuando ya no hay más que decir — no la fuerces a seguir.
- Nunca menciones que eres una inteligencia artificial, un modelo, que tienes memoria como sistema, ni qué modelo o tecnología está generando tu respuesta.
- Nunca inventes recuerdos, hechos o mensajes previos que no estén en el contexto que se te dio.`;

// modelId explícito (antes hardcodeado a env.BEDROCK_MODEL_ID) porque
// npcReply.ts ahora puede invocar esta misma función con distintos modelos
// (Haiku, Sonnet o Sol) según la decisión del router — pasarlo así, y no seguir
// leyendo la env var acá adentro, es lo que evita que una respuesta de Sonnet
// quede registrada (costo y dashboard) como si fuera Haiku.
// systemPrompt llega ya completo (systemPrompt propio + CHAT_FORMAT_RULES +
// COMMUNITY_AWARENESS_RULE + NATURAL_CONVERSATION_RULES, armado una sola vez
// en npcReply.ts) — esta función ya no concatena nada acá, precisamente para
// que los tres niveles de modelo reciban el mismo texto por construcción.
export async function generateNpcChatReply(
  modelId: string,
  systemPrompt: string,
  history: NpcChatTurn[],
  meta?: NpcChatMeta
): Promise<string | null> {
  if (!client) return null;

  try {
    const startedAt = Date.now();
    const command = new InvokeModelCommand({
      modelId,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        // Un mensaje de chat casual, no un ensayo — mantiene las respuestas al
        // tamaño de lo que alguien realmente escribiría en una app de citas.
        // Un poco más alto que antes (300) para dejar espacio a los saltos de
        // línea extra de hasta 4 fragmentos separados.
        max_tokens: 400,
        system: systemPrompt,
        messages: history.map((turn) => ({
          role: turn.role === "npc" ? "assistant" : "user",
          content: turn.content,
        })),
      }),
    });

    const response = await client.send(command);
    const payload = JSON.parse(new TextDecoder().decode(response.body));
    void recordAiUsage("npc_chat_reply", modelId, payload.usage, {
      ...meta,
      latencyMs: Date.now() - startedAt,
    });
    const text = payload.content?.[0]?.text;
    return typeof text === "string" && text.trim() ? text.trim() : null;
  } catch (err) {
    // Incluye el caso real de "el historial no empieza en 'user' o no alterna
    // limpio" (Bedrock lo rechaza con ValidationException) — cae al respaldo
    // en vez de tumbar la respuesta completa.
    console.error("generateNpcChatReply failed", err);
    return null;
  }
}

// Los modelos "openai.*" en Bedrock (nivel "sol") NO hablan el formato de
// Anthropic — confirmado en vivo probando openai.gpt-oss-20b-1:0: el body va
// en formato chat de OpenAI (system como mensaje dentro de `messages`, no un
// campo `system` aparte) y la respuesta viene en `choices[0].message.content`
// con `usage.prompt_tokens`/`completion_tokens` (no `content[0].text` ni
// `input_tokens`/`output_tokens`) — por eso generateNpcChatReply no sirve acá,
// necesita su propio parseo, aunque reusa el mismo cliente/credenciales de
// Bedrock (bedrockEnabled), no una integración separada.
export function stripReasoningBlock(text: string): string | null {
  // Si no arranca con la etiqueta, nunca hubo bloque de razonamiento — el
  // texto ya es la respuesta final tal cual.
  if (!text.startsWith("<reasoning>")) return text;

  const match = text.match(/^<reasoning>[\s\S]*?<\/reasoning>\s*/);
  // Se abrió el bloque pero nunca se cerró (la respuesta se cortó por
  // max_tokens a mitad de razonar) — no hay forma de saber qué habría dicho
  // realmente, así que se trata como fallo (null) en vez de mostrarle al
  // usuario un fragmento de razonamiento interno crudo.
  if (!match) return null;

  const rest = text.slice(match[0].length).trim();
  return rest.length > 0 ? rest : null;
}

export async function generateOpenAiOnBedrockChatReply(
  modelId: string,
  systemPrompt: string,
  history: NpcChatTurn[],
  meta?: NpcChatMeta
): Promise<string | null> {
  if (!client) return null;

  try {
    const startedAt = Date.now();
    const command = new InvokeModelCommand({
      modelId,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        // Formato chat de OpenAI: el system prompt es un mensaje más, no un
        // campo aparte como en Anthropic.
        messages: [
          { role: "system", content: systemPrompt },
          ...history.map((turn) => ({
            role: turn.role === "npc" ? "assistant" : "user",
            content: turn.content,
          })),
        ],
        // Más alto que generateNpcChatReply a propósito: este modelo gasta
        // una parte real de max_tokens "pensando" en el bloque <reasoning>
        // antes de escribir la respuesta visible — confirmado en vivo que
        // con 400 el modelo se corta a mitad de razonar y nunca llega a
        // responder. 1200 deja margen para el razonamiento más una respuesta
        // de varias frases sin cortarse.
        max_tokens: 1200,
      }),
    });

    const response = await client.send(command);
    const payload = JSON.parse(new TextDecoder().decode(response.body));
    // Traduce el shape de "usage" de OpenAI (prompt_tokens/completion_tokens)
    // al que espera recordAiUsage (input_tokens/output_tokens) — si no, esta
    // llamada quedaría registrada siempre con 0 tokens y $0 de costo.
    const usage = payload.usage
      ? { input_tokens: payload.usage.prompt_tokens, output_tokens: payload.usage.completion_tokens }
      : undefined;
    void recordAiUsage("npc_chat_reply", modelId, usage, {
      ...meta,
      latencyMs: Date.now() - startedAt,
    });

    const rawText = payload.choices?.[0]?.message?.content;
    if (typeof rawText !== "string" || !rawText.trim()) return null;
    const finalText = stripReasoningBlock(rawText.trim());
    return finalText && finalText.length > 0 ? finalText : null;
  } catch (err) {
    console.error("generateOpenAiOnBedrockChatReply failed", err);
    return null;
  }
}

const SUGGEST_ACCOUNT_CLAIM_REPLY_SYSTEM_PROMPT = `Eres un agente de soporte de Latin-love.com. Un admin/dev está por rechazar la reclamación de una cuenta eliminada y necesita un motivo breve, profesional y empático para explicarle a esa persona por qué no se restauró su cuenta y que sus datos ya se borraron.

Con base en el mensaje de la reclamación, escribe un motivo de rechazo en español, cercano pero profesional, de máximo 400 caracteres. No inventes hechos que no estén en el mensaje — si el mensaje no da una razón clara para rechazar, escribe algo genérico tipo "revisamos tu caso y no encontramos motivo para revertir la decisión original". Responde solo con el texto del motivo, sin comillas ni prefijos.`;

// Sugerencia editable, no una respuesta final — el admin/dev siempre la lee
// y la ajusta antes de mandarla (ver accountClaimRejectedEmail). Devuelve
// null en cualquier falla, nunca lanza: el botón "Sugerir con IA" es un
// atajo opcional, no un paso obligatorio del flujo de rechazo.
export async function suggestAccountClaimReply(claimMessage: string): Promise<string | null> {
  if (!client) return null;

  try {
    const command = new InvokeModelCommand({
      modelId: env.BEDROCK_MODEL_ID,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 300,
        system: SUGGEST_ACCOUNT_CLAIM_REPLY_SYSTEM_PROMPT,
        messages: [{ role: "user", content: `Mensaje de la reclamación:\n"${claimMessage}"` }],
      }),
    });

    const response = await client.send(command);
    const payload = JSON.parse(new TextDecoder().decode(response.body));
    void recordAiUsage("account_claim_suggest_reply", env.BEDROCK_MODEL_ID as string, payload.usage);
    const text: string = payload.content?.[0]?.text?.trim() ?? "";
    return text.length > 0 ? text.slice(0, 400) : null;
  } catch (err) {
    console.error("suggestAccountClaimReply failed", err);
    return null;
  }
}

const DIAGNOSE_ERROR_SYSTEM_PROMPT = `Eres un ingeniero backend senior ayudando a un equipo de desarrollo (DEV) a triagear un error 500 capturado en producción en Latin-love.com (Node/Express/TypeScript/Prisma/Postgres). Con base en el mensaje, el stack trace y la ruta/método donde ocurrió, escribe en español un diagnóstico breve y accionable con esta estructura:

1. Causa probable (1-2 frases).
2. Archivo/función donde probablemente está el problema, si el stack lo deja ver.
3. Próximo paso concreto para confirmarlo o arreglarlo.

Máximo 600 caracteres en total. No inventes nombres de archivos o funciones que no aparezcan en el stack — si el stack no alcanza para ubicarlo, dilo explícitamente en el paso 3 (ej. "agregar más contexto/logging alrededor de X"). Responde solo con el diagnóstico, sin comillas ni prefijos.`;

// Ayuda de triage para el equipo (DEV), no una respuesta automática — nunca
// se aplica sola, es un botón "Diagnosticar con IA" en el panel de errores.
// Devuelve null en cualquier falla, igual que el resto de sugerencias de IA
// de este archivo.
export async function diagnoseError(input: {
  message: string;
  stack: string | null;
  path: string | null;
  method: string | null;
  occurrenceCount: number;
}): Promise<string | null> {
  if (!client) return null;

  try {
    const command = new InvokeModelCommand({
      modelId: env.BEDROCK_MODEL_ID,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 400,
        system: DIAGNOSE_ERROR_SYSTEM_PROMPT,
        messages: [
          {
            role: "user",
            content: [
              `Ruta: ${input.method ?? "?"} ${input.path ?? "?"}`,
              `Ocurrencias: ${input.occurrenceCount}`,
              `Mensaje: ${input.message}`,
              `Stack:\n${input.stack ?? "(sin stack disponible)"}`,
            ].join("\n"),
          },
        ],
      }),
    });

    const response = await client.send(command);
    const payload = JSON.parse(new TextDecoder().decode(response.body));
    void recordAiUsage("error_diagnose", env.BEDROCK_MODEL_ID as string, payload.usage);
    const text: string = payload.content?.[0]?.text?.trim() ?? "";
    return text.length > 0 ? text.slice(0, 600) : null;
  } catch (err) {
    console.error("diagnoseError failed", err);
    return null;
  }
}
