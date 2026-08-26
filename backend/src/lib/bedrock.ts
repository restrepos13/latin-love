import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import { env, bedrockEnabled } from "../config/env";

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
  if (!client) return { matchedLabels: [], suggestedTags: [] };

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

  const jsonStart = text.indexOf("{");
  const jsonEnd = text.lastIndexOf("}");
  if (jsonStart === -1 || jsonEnd === -1) return { matchedLabels: [], suggestedTags: [] };

  const parsed = JSON.parse(text.slice(jsonStart, jsonEnd + 1));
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
