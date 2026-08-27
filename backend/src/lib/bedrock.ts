import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import { env, bedrockEnabled } from "../config/env";
import { prisma } from "./prisma";
import { estimateCostUsd } from "./aiPricing";
import {
  npcSuggestResponseSchema,
  type NpcSuggestRequestInput,
  type NpcSuggestResult,
} from "../modules/admin/npc.schemas";
import {
  campaignEmailGenerateResponseSchema,
  type CampaignEmailGenerateResult,
} from "../modules/campaigns/campaigns.schemas";

const client = bedrockEnabled
  ? new BedrockRuntimeClient({
      region: env.AWS_REGION,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID as string,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY as string,
      },
    })
  : undefined;

const MAX_SUGGESTED_TAGS = 5;

// Se llama después de cada respuesta real de Bedrock (éxito o no del parseo
// posterior — igual se cobró la llamada) — nunca lanza, es puro registro para
// el panel de gasto, no debe poder afectar el resultado real de la llamada.
async function recordAiUsage(feature: string, model: string, usage: { input_tokens?: number; output_tokens?: number } | undefined): Promise<void> {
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
function extractJsonBlock(text: string): unknown | null {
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

const NPC_SUGGEST_SYSTEM_PROMPT = `Eres una diseñadora narrativa y psicóloga de personajes para Latin-love.com, una app de citas con personajes automatizados que deben sentirse como personas reales y consistentes. Te doy el borrador actual de un personaje, que puede estar incompleto. Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional ni bloques de código, con este formato exacto:
{"suggestions": {"lifeGoals": string[], "fears": string[], "insecurities": string[], "appGoals": string[], "boundaryTopics": string[], "discomfortTriggers": string[], "knowledgeTopics": [{"topic": string, "level": number}], "definingEvents": [{"title": string, "description": string}], "socialCircle": [{"type": string, "name": string, "description": string}]}, "inconsistencies": string[]}

Reglas:
- Solo incluye en "suggestions" las claves de campos que el borrador tenga vacíos — si un campo ya tiene contenido, NO lo incluyas en la respuesta.
- Las sugerencias deben ser coherentes entre sí y con lo que ya está definido del personaje (nombre, arquetipo, personalidad, historia, motivación, país/ciudad).
- "knowledgeTopics[].level" va de 0 (no sabe nada) a 5 (experto o apasionado) — un personaje no debe ser experto en todo, varía los niveles.
- "inconsistencies": frases cortas en español señalando contradicciones reales entre campos ya llenos del personaje (por ejemplo, una motivación que contradice su historia). Si no encuentras ninguna, devuelve un array vacío.
- No inventes datos sensibles, ofensivos o discriminatorios. No agregues texto fuera del JSON.`;

function keepOnlyEmptyFields<T extends Record<string, unknown>>(
  draft: Record<string, unknown>,
  suggestions: T
): T {
  const filtered = {} as T;
  for (const key of Object.keys(suggestions) as (keyof T)[]) {
    const current = draft[key as string];
    const isEmpty = Array.isArray(current) ? current.length === 0 : !current;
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
export async function suggestNpcTraits(draft: NpcSuggestRequestInput): Promise<NpcSuggestResult> {
  const empty: NpcSuggestResult = { suggestions: {}, inconsistencies: [] };
  if (!client) return empty;

  const command = new InvokeModelCommand({
    modelId: env.BEDROCK_MODEL_ID,
    contentType: "application/json",
    accept: "application/json",
    body: JSON.stringify({
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: 1536,
      system: NPC_SUGGEST_SYSTEM_PROMPT,
      messages: [{ role: "user", content: JSON.stringify(draft) }],
    }),
  });

  const response = await client.send(command);
  const payload = JSON.parse(new TextDecoder().decode(response.body));
  void recordAiUsage("npc_suggest", env.BEDROCK_MODEL_ID as string, payload.usage);
  const text: string = payload.content?.[0]?.text ?? "";

  const parsed = npcSuggestResponseSchema.safeParse(extractJsonBlock(text));
  if (!parsed.success) return empty;

  return {
    suggestions: keepOnlyEmptyFields(draft, parsed.data.suggestions),
    inconsistencies: parsed.data.inconsistencies,
  };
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
