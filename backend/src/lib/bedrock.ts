import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import { env, bedrockEnabled } from "../config/env";
import {
  npcSuggestResponseSchema,
  type NpcSuggestRequestInput,
  type NpcSuggestResult,
} from "../modules/admin/npc.schemas";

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
  const text: string = payload.content?.[0]?.text ?? "";

  const parsed = npcSuggestResponseSchema.safeParse(extractJsonBlock(text));
  if (!parsed.success) return empty;

  return {
    suggestions: keepOnlyEmptyFields(draft, parsed.data.suggestions),
    inconsistencies: parsed.data.inconsistencies,
  };
}
