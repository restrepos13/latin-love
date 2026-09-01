import { InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import { env } from "../config/env";
import { client, extractJsonBlock, recordAiUsage } from "./bedrock";
import {
  cupidoIaResponseSchema,
  expandTipResponseSchema,
  type CupidoIaResult,
} from "../modules/cupidoIa/cupidoIa.schemas";

// Modeladas en suggestNpcTraits/generateCampaignEmail (bedrock.ts), NO en
// generateNpcChatReply: esa está pensada para burbujas de chat cortas
// (max_tokens: 400, sin schema JSON) y un objeto {headline, description,
// tips: [3]} fácilmente pasa ese límite, dejando el JSON truncado a mitad.
// Acá cada función usa un prompt de un solo turno (sin historial),
// max_tokens: 1536, y extractJsonBlock + Zod contra un schema propio.

// Modelo Bedrock usado hoy por las 4 funciones de este archivo (Haiku) —
// mismo modelo ya usado para tareas comparables en bedrock.ts (redacción de
// campañas, diagnóstico para devs), que cubre bien el nivel de razonamiento
// que piden estos 3 modos. Sonnet 5 real existe pero todavía no tiene acceso
// habilitado en la cuenta de AWS; cuando se habilite, cambiar esta constante
// (por ejemplo a env.BEDROCK_SONNET_MODEL_ID) es un cambio de una sola
// línea — ninguna de las 4 funciones de abajo necesita tocarse.
const CUPIDO_IA_MODEL_ID = env.BEDROCK_MODEL_ID;

export interface ProfileForPrompt {
  name: string;
  bio?: string | null;
  country?: string | null;
  city?: string | null;
  seekingType?: string | null;
  idealWeekend?: string | null;
  partnerValue?: string | null;
  wantsKids?: string | null;
}

export interface SharedSignals {
  interests: string[];
  intentions: string[];
  languages: string[];
}

function buildProfileSummary(profile: ProfileForPrompt): string {
  const lines = [
    `Nombre: ${profile.name}`,
    profile.bio ? `Bio: ${profile.bio}` : null,
    profile.country || profile.city ? `Ubicación: ${[profile.city, profile.country].filter(Boolean).join(", ")}` : null,
    profile.seekingType ? `Qué busca en la app: ${profile.seekingType}` : null,
    profile.idealWeekend ? `Fin de semana ideal: ${profile.idealWeekend}` : null,
    profile.partnerValue ? `Lo que más valora en una pareja: ${profile.partnerValue}` : null,
    profile.wantsKids ? `¿Quiere tener hijos?: ${profile.wantsKids}` : null,
  ].filter((line): line is string => Boolean(line));
  return lines.length ? lines.join("\n") : "(perfil sin datos suficientes todavía)";
}

function formatSharedSignals(signals: SharedSignals): string {
  const parts = [
    signals.interests.length ? `Intereses en común: ${signals.interests.join(", ")}` : null,
    signals.intentions.length ? `Intenciones en común: ${signals.intentions.join(", ")}` : null,
    signals.languages.length ? `Idiomas en común: ${signals.languages.join(", ")}` : null,
  ].filter((line): line is string => Boolean(line));
  return parts.length ? parts.join("\n") : "(sin señales compartidas detectadas todavía)";
}

// "Dame otra opción" reusa el mismo endpoint con los tips ya vistos — sin
// esto, pedir otra opción con un prompt casi idéntico solía devolver casi lo
// mismo dicho distinto, que no es lo que alguien espera de "otra opción".
function formatExclusion(previousTips: string[]): string {
  if (previousTips.length === 0) return "";
  return `\n\nYa le mostraste estos tips antes — dale un set DISTINTO, no los repitas ni los reparafrasees:\n${previousTips.map((tip) => `- ${tip}`).join("\n")}`;
}

// Llamada compartida por las 3 funciones que devuelven {headline, description,
// tips: [3]} — cada una solo arma su propio system prompt + user prompt.
async function callCupidoIaJson(feature: string, systemPrompt: string, userPrompt: string): Promise<CupidoIaResult | null> {
  if (!client) return null;

  try {
    const command = new InvokeModelCommand({
      modelId: CUPIDO_IA_MODEL_ID,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 1536,
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
      }),
    });

    const response = await client.send(command);
    const payload = JSON.parse(new TextDecoder().decode(response.body));
    void recordAiUsage(feature, CUPIDO_IA_MODEL_ID as string, payload.usage);
    const text: string = payload.content?.[0]?.text ?? "";

    const parsed = cupidoIaResponseSchema.safeParse(extractJsonBlock(text));
    return parsed.success ? parsed.data : null;
  } catch (err) {
    console.error(`${feature} failed`, err);
    return null;
  }
}

const ANALYZE_FLECHAZO_SYSTEM_PROMPT = `Eres Cupido IA, un asistente de citas cálido, directo y concreto para Latin-love.com. Analizas un match ya existente entre dos personas y les explicas, con datos reales de sus dos perfiles, por qué podrían tener química. Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional ni bloques de código, con este formato exacto:
{"headline": string, "description": string, "tips": [string, string, string]}

Reglas:
- "headline": un titular corto (máximo 8 palabras) y alentador sobre este match en concreto, no genérico.
- "description": UNA sola frase que resuma por qué encajan, mencionando algo concreto de los dos perfiles (un interés compartido, una coincidencia del quiz, algo de sus bios) — nunca una frase que serviría para cualquier match.
- "tips": exactamente 3 tips cortos y accionables para esta conversación en particular, cada uno mencionando algo concreto (un tema puntual para sacar, una pregunta específica, un plan posible) — nunca consejos genéricos de citas como "sé tú mismo" o "pregúntale sobre sus intereses".
- Tono cálido, en español, como un amigo que da consejos, no como un manual.
- Si la información de alguno de los dos perfiles es escasa, trabaja igual con lo que hay — nunca inventes datos que no te dieron.`;

const IMPROVE_PROFILE_SYSTEM_PROMPT = `Eres Cupido IA, un asistente de citas cálido, directo y concreto para Latin-love.com. Revisas el perfil de un usuario y le das consejos concretos para mejorarlo y conseguir más matches de calidad. Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional ni bloques de código, con este formato exacto:
{"headline": string, "description": string, "tips": [string, string, string]}

Reglas:
- "headline": un titular corto (máximo 8 palabras) sobre el estado general del perfil.
- "description": UNA sola frase resumiendo la oportunidad principal de mejora, concreta a este perfil (no un consejo genérico).
- "tips": exactamente 3 tips cortos y accionables, cada uno señalando algo específico y editable del perfil (una frase de bio a ajustar, un dato que falta, un tipo de foto que ayudaría) — nunca consejos genéricos como "sé auténtico" o "sube buenas fotos" sin más detalle.
- Tono cálido y constructivo, en español, nunca crítico o condescendiente.
- Si el perfil tiene poca información, el primer tip debe ser sobre completar eso — sigue siendo concreto sobre qué falta.`;

const SUGGEST_OPENERS_SYSTEM_PROMPT = `Eres Cupido IA, un asistente de citas cálido, directo y concreto para Latin-love.com. Sugieres formas de iniciar o retomar la conversación con un match ya existente, usando datos reales de los dos perfiles. Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional ni bloques de código, con este formato exacto:
{"headline": string, "description": string, "tips": [string, string, string]}

Reglas:
- "headline": un titular corto (máximo 8 palabras) sobre la oportunidad de conversación con este match.
- "description": UNA sola frase señalando el mejor tema o gancho concreto para arrancar, basado en algo real de los dos perfiles.
- "tips": exactamente 3 aperturas de conversación distintas, CADA UNA como un mensaje concreto y listo para mandar (no una descripción del mensaje) — mencionando algo específico del otro perfil (un interés, su ciudad, algo de su bio), nunca un genérico "Hola, ¿cómo estás?".
- Tono natural, como alguien texteando de verdad, en español, sin sonar a plantilla de manual de citas.
- Si hay pocas señales compartidas, basa las aperturas en lo que sí está disponible del perfil del match (bio, ciudad, intereses propios) en vez de inventar coincidencias que no existen.`;

const EXPAND_TIP_SYSTEM_PROMPT = `Eres Cupido IA, un asistente de citas cálido, directo y concreto para Latin-love.com. Ya le diste a un usuario un tip corto y accionable; ahora te pide que se lo expliques con más detalle y ejemplos concretos de cómo aplicarlo. Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional ni bloques de código, con este formato exacto:
{"text": string}

Reglas:
- "text": 2 a 4 frases que expandan el tip original con ejemplos concretos y accionables (una frase exacta que podría usar, un detalle específico que podría agregar) — nunca repitas el tip tal cual ni des una explicación abstracta sin ejemplos.
- Tono cálido y cercano, en español.
- Usa el contexto que te dan (de qué modo de Cupido IA viene el tip) para que el ejemplo sea relevante a esa situación.`;

// "Analiza un flechazo" — no necesita historial de chat, solo los dos
// Profile (propio y del match) vía createMatcher, igual que
// GET /discovery/:userId ya hace para calcular afinidad.
export async function analyzeFlechazo(
  myProfile: ProfileForPrompt,
  matchProfile: ProfileForPrompt,
  sharedSignals: SharedSignals,
  previousTips: string[] = []
): Promise<CupidoIaResult | null> {
  const userPrompt = `Mi perfil:\n${buildProfileSummary(myProfile)}\n\nPerfil del match:\n${buildProfileSummary(
    matchProfile
  )}\n\nSeñales compartidas:\n${formatSharedSignals(sharedSignals)}${formatExclusion(previousTips)}`;
  return callCupidoIaJson("cupido_ia_flechazo", ANALYZE_FLECHAZO_SYSTEM_PROMPT, userPrompt);
}

// "Mejora mi perfil" — solo el perfil propio, no hay a quién compararlo.
export async function improveProfile(
  myProfile: ProfileForPrompt,
  previousTips: string[] = []
): Promise<CupidoIaResult | null> {
  const userPrompt = `Mi perfil:\n${buildProfileSummary(myProfile)}${formatExclusion(previousTips)}`;
  return callCupidoIaJson("cupido_ia_profile_tips", IMPROVE_PROFILE_SYSTEM_PROMPT, userPrompt);
}

// "Iniciar conversación" — mismos datos de entrada que analyzeFlechazo, otro
// system prompt (aperturas de mensaje concretas en vez de análisis).
export async function suggestOpeners(
  myProfile: ProfileForPrompt,
  matchProfile: ProfileForPrompt,
  sharedSignals: SharedSignals,
  previousTips: string[] = []
): Promise<CupidoIaResult | null> {
  const userPrompt = `Mi perfil:\n${buildProfileSummary(myProfile)}\n\nPerfil del match:\n${buildProfileSummary(
    matchProfile
  )}\n\nSeñales compartidas:\n${formatSharedSignals(sharedSignals)}${formatExclusion(previousTips)}`;
  return callCupidoIaJson("cupido_ia_openers", SUGGEST_OPENERS_SYSTEM_PROMPT, userPrompt);
}

// Expande un tip puntual de "Mejora mi perfil" en un párrafo corto con
// ejemplos — esta función no tiene a quién mandarle un mensaje, así que
// devuelve texto para mostrar inline en vez del trío headline/tips.
export async function expandTip(tipText: string, context: string): Promise<string | null> {
  if (!client) return null;

  try {
    const command = new InvokeModelCommand({
      modelId: CUPIDO_IA_MODEL_ID,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 1536,
        system: EXPAND_TIP_SYSTEM_PROMPT,
        messages: [{ role: "user", content: `Tip a expandir: "${tipText}"\nContexto: ${context || "(sin contexto adicional)"}` }],
      }),
    });

    const response = await client.send(command);
    const payload = JSON.parse(new TextDecoder().decode(response.body));
    void recordAiUsage("cupido_ia_expand_tip", CUPIDO_IA_MODEL_ID as string, payload.usage);
    const text: string = payload.content?.[0]?.text ?? "";

    const parsed = expandTipResponseSchema.safeParse(extractJsonBlock(text));
    return parsed.success ? parsed.data.text : null;
  } catch (err) {
    console.error("expandTip failed", err);
    return null;
  }
}
