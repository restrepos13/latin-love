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

// TODO(bedrock): swap this template for a real call to AWS Bedrock
// (system prompt = input.systemPrompt, turns = input.history) once the
// Bedrock integration is wired up. Keep the same function signature so
// nothing else in the codebase needs to change.
export async function generateNpcReply(input: GenerateNpcReplyInput): Promise<string> {
  const message = lastUserMessage(input.history).trim();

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
