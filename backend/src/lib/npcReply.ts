import { generateNpcChatReply } from "./bedrock";
import { detectViolation } from "./contentFilter";

export interface NpcReplyTurn {
  role: "user" | "npc";
  content: string;
}

export interface GenerateNpcReplyInput {
  systemPrompt: string;
  history: NpcReplyTurn[];
}

const GREETING_PATTERN = /^\s*(hola|hey|hi|buenas|qu[eé] tal)/i;

function lastUserMessage(history: NpcReplyTurn[]): string {
  for (let i = history.length - 1; i >= 0; i -= 1) {
    if (history[i].role === "user") return history[i].content;
  }
  return "";
}

// Respaldo si Bedrock no está configurado, la llamada falla, o el texto
// generado no pasa el filtro de contenido — nunca debe dejar al usuario sin
// respuesta ni exponer un error.
function templateReply(history: NpcReplyTurn[]): string {
  const message = lastUserMessage(history).trim();

  if (!message) {
    return "Hola! ¿Cómo estás?";
  }
  if (GREETING_PATTERN.test(message)) {
    return "Hola! Qué gusto que me escribas, ¿cómo va tu día?";
  }
  if (message.endsWith("?")) {
    return "Buena pregunta, déjame pensarlo un momento... cuéntame más de eso.";
  }
  return "Jaja me haces reír, cuéntame más de eso.";
}

export async function generateNpcReply(input: GenerateNpcReplyInput): Promise<string> {
  const aiReply = await generateNpcChatReply(input.systemPrompt, input.history);
  // Mismo filtro que ya corre sobre los mensajes de usuarios reales
  // (contentFilter.ts) — la IA no debería generar esto nunca dado el system
  // prompt, pero es la única red de seguridad antes de que un mensaje le
  // llegue de verdad a otra persona.
  if (aiReply && !(await detectViolation(aiReply))) {
    return aiReply;
  }
  return templateReply(input.history);
}

// Al menos 1, como mucho 4 — más que eso empieza a sentirse como una
// ráfaga de notificaciones en vez de alguien texteando.
const MAX_FRAGMENTS = 4;

// npc.service.ts manda cada fragmento como su propia fila de Message, con
// una pausa entre cada uno — separado de generateNpcReply a propósito para
// que el filtro de contenido siga evaluando el texto completo de una sola
// vez, no fragmento por fragmento.
export function splitIntoMessageFragments(text: string): string[] {
  const parts = text
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (parts.length === 0) return [text.trim()];
  if (parts.length <= MAX_FRAGMENTS) return parts;

  // El prompt pide 2-4, pero no es una garantía dura — si el modelo se pasó,
  // se agrupan los sobrantes en el último fragmento en vez de perder
  // contenido o mandar una avalancha de mensajes.
  const head = parts.slice(0, MAX_FRAGMENTS - 1);
  const tail = parts.slice(MAX_FRAGMENTS - 1).join(" ");
  return [...head, tail];
}
