import { InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import { env } from "../config/env";
import { client, recordAiUsage } from "./bedrock";
import { LANGUAGES } from "./languages";
import { getBooleanSetting, isAiBudgetExceeded } from "./settings";

// Decisión de si dos personas necesitan traducción entre sí, a partir de su
// Profile.primaryLanguage — null se trata como "es" (mercado principal de la
// app) para reducir el caso "nadie configuró su idioma". Función PURA,
// testeable directo con valores planos, mismo patrón que
// applyChronotypeAdjustment (npc.service.ts) / parseRouterDecision
// (modelRouter.ts).
export interface TranslationDecision {
  translate: boolean;
  targetLang: string;
}

export function shouldTranslate(senderLang: string | null, recipientLang: string | null): TranslationDecision {
  const sender = senderLang ?? "es";
  const recipient = recipientLang ?? "es";
  return { translate: sender !== recipient, targetLang: recipient };
}

function languageName(code: string): string {
  return LANGUAGES.find((lang) => lang.code === code)?.name ?? code;
}

// Traduce un solo mensaje de chat al idioma indicado. Prompt de un solo
// turno, sin schema JSON (a diferencia de las funciones de cupidoIa.ts) —
// entrada y salida son texto plano, más parecido a auditChatReply en
// simplicidad que a suggestNpcTraits.
async function attemptTranslation(text: string, targetLanguageCode: string): Promise<string | null> {
  if (!client) return null;

  try {
    const command = new InvokeModelCommand({
      modelId: env.BEDROCK_MODEL_ID,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 500,
        system: `Traduces mensajes de chat de una app de citas al idioma ${languageName(
          targetLanguageCode
        )}. Responde ÚNICAMENTE con la traducción, sin comillas, sin explicaciones, sin texto adicional antes o después. Conserva el tono casual y la puntuación/emojis del mensaje original. Si el mensaje ya está en ${languageName(
          targetLanguageCode
        )}, devuélvelo tal cual.`,
        messages: [{ role: "user", content: text }],
      }),
    });

    const response = await client.send(command);
    const payload = JSON.parse(new TextDecoder().decode(response.body));
    void recordAiUsage("message_translation", env.BEDROCK_MODEL_ID as string, payload.usage);
    const translated = payload.content?.[0]?.text;
    return typeof translated === "string" && translated.trim() ? translated.trim() : null;
  } catch (err) {
    console.error("translateText failed", err);
    return null;
  }
}

// Nunca lanza: si Bedrock no está configurado o ambos intentos fallan,
// devuelve null — el llamador debe tratar eso como "no hubo traducción" (se
// muestra/usa el original), nunca como un error visible para quien está
// chateando. Un reintento (no más — esto corre en el camino síncrono de
// enviar un mensaje) reduce bastante el caso de una falla transitoria de
// Bedrock; si de verdad se necesitaba traducir y los dos intentos fallan,
// quien reciba el mensaje ve el original tal cual — trade-off aceptado
// antes que bloquear o retrasar más el envío.
export async function translateText(text: string, targetLanguageCode: string): Promise<string | null> {
  // Interruptor global del panel y tope de gasto. Se comprueban acá, en el
  // único punto por el que pasan todas las traducciones, para que apagarlo
  // valga tanto para el chat entre personas como para el personaje IA sin
  // tener que acordarse de tocar los dos sitios. Devolver null es "no hubo
  // traducción", que ambos llamadores ya saben manejar.
  if (!(await getBooleanSetting("translation_enabled"))) return null;
  if (await isAiBudgetExceeded()) return null;

  const first = await attemptTranslation(text, targetLanguageCode);
  if (first) return first;
  return attemptTranslation(text, targetLanguageCode);
}
