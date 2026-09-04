import { bedrockEnabled } from "../config/env";
import { getStringSetting } from "./settings";
import {
  generateNpcChatReply,
  generateOpenAiOnBedrockChatReply,
  CHAT_FORMAT_RULES,
  COMMUNITY_AWARENESS_RULE,
  NATURAL_CONVERSATION_RULES,
  type NpcChatMeta,
} from "./bedrock";
import { classifyMessageComplexity, applyModelOverrides, type RouterDecision } from "./modelRouter";
import { detectViolation } from "./contentFilter";

export interface NpcReplyTurn {
  role: "user" | "npc";
  content: string;
}

export interface GenerateNpcReplyInput {
  systemPrompt: string;
  history: NpcReplyTurn[];
  // Para atribuir el costo/registro de esta conversación en AiUsageLog — se
  // agregan como opcionales para no romper llamadores/tests existentes que
  // todavía no los pasan; sin ellos, el registro simplemente queda sin
  // matchId/userId (igual que hoy).
  matchId?: string;
  userId?: string;
  /**
   * Número propio que este personaje SÍ puede entregar en esta conversación
   * (ver canSharePhone en npcRelationship.ts). Sin esto, el filtro de contenido
   * rechazaría la respuesta por contener un teléfono y la cascada acabaría
   * cayendo en una frase enlatada — la persona pediría el número y recibiría
   * "cuéntame más de eso".
   */
  allowedPhone?: string | null;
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

type Tier = RouterDecision["model"];

// Cascada FIJA por nivel de arranque — arrays literales, no aritmética de
// índices, para que sea estructuralmente imposible loopear o saltarse un
// nivel. sol siempre cae hacia sonnet y luego haiku; sonnet cae a haiku;
// haiku no tiene a dónde caer (ya es el nivel base).
const CASCADE: Record<Tier, Tier[]> = {
  sol: ["sol", "sonnet", "haiku"],
  sonnet: ["sonnet", "haiku"],
  haiku: ["haiku"],
};

// El ID de cada nivel se lee de la configuración en caliente, con la variable
// de entorno como valor por defecto (ver settingsCatalog.ts). Así, corregir un
// ID mal escrito —como el prefijo "us." que faltaba en Sonnet y hacía fallar
// cada llamada— es editar un campo en el panel, no entrar al servidor.
async function modelIdForTier(tier: Tier): Promise<string> {
  if (tier === "sonnet") return getStringSetting("bedrock_sonnet_model_id");
  if (tier === "sol") return getStringSetting("bedrock_sol_model_id");
  return getStringSetting("bedrock_model_id");
}

// Se filtra ANTES de intentar la llamada (no se depende únicamente del
// "if (!client) return null" interno de cada generador como red de
// seguridad) — evita un round-trip desperdiciado y una línea de log confusa
// cuando un nivel simplemente no está configurado.
//
// Un nivel cuyo ID quedó vacío en el panel cuenta como apagado: es justamente
// la forma de desactivarlo sin desplegar.
async function tierEnabled(tier: Tier): Promise<boolean> {
  // La puerta es tener un ID configurado para ese nivel, y nada más.
  //
  // Antes se consultaban además sonnetEnabled/solEnabled, que se calculan al
  // ARRANCAR desde las variables de entorno. Eso volvía inútil el ajuste del
  // panel: en un servidor donde BEDROCK_SONNET_MODEL_ID no está definida,
  // escribir el ID desde la interfaz guardaba el valor y el nivel seguía
  // apagado igual — un no-op silencioso, justo lo que la configuración en
  // caliente existe para evitar.
  //
  // bedrockEnabled sí es correcto acá: sin credenciales de AWS no hay ningún
  // nivel posible, y eso no se puede cambiar desde el panel.
  if (!bedrockEnabled) return false;
  return Boolean(await modelIdForTier(tier));
}

// Los tres niveles son Bedrock — mismo cliente/credenciales de AWS. Haiku y
// Sonnet son modelos Anthropic (formato de mensajes propio de Claude); "sol"
// es un modelo "openai.*" en Bedrock, que habla el formato de chat de OpenAI
// y necesita su propio parseo (ver generateOpenAiOnBedrockChatReply).
async function generateForTier(
  tier: Tier,
  fullSystemPrompt: string,
  history: NpcReplyTurn[],
  meta: NpcChatMeta
): Promise<string | null> {
  const modelId = await modelIdForTier(tier);
  if (tier === "sol") {
    return generateOpenAiOnBedrockChatReply(modelId, fullSystemPrompt, history, meta);
  }
  return generateNpcChatReply(modelId, fullSystemPrompt, history, meta);
}

// Última red de seguridad contra la raya larga/guion doble: CHAT_FORMAT_RULES
// ya se lo prohíbe al modelo, pero una instrucción negativa en el prompt
// nunca es una garantía del 100% — un modelo de lenguaje se la salta de vez
// en cuando (confirmado en vivo). Esto lo reemplaza de forma determinística
// en vez de confiar solo en que el modelo obedezca. Se elige coma (la
// primera alternativa que el propio prompt sugiere) porque en la inmensa
// mayoría de los casos el guion está uniendo dos ideas de la misma oración,
// que es exactamente lo que una coma hace de forma natural.
function stripEmDashes(text: string): string {
  return text
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s+-{2,}\s*/g, ", ")
    .replace(/,\s*,/g, ",")
    .replace(/,(\s*[.!?])/g, "$1");
}

export async function generateNpcReply(input: GenerateNpcReplyInput): Promise<string> {
  const decision = applyModelOverrides(
    await classifyMessageComplexity(lastUserMessage(input.history), input.history)
  );

  // Se arma UNA sola vez acá, no por modelo — así los tres niveles (Haiku,
  // Sonnet, Sol) reciben exactamente el mismo texto de personalidad + reglas,
  // por construcción, y "suenan a la misma persona" sin importar cuál termine
  // respondiendo.
  const fullSystemPrompt =
    input.systemPrompt + CHAT_FORMAT_RULES + COMMUNITY_AWARENESS_RULE + NATURAL_CONVERSATION_RULES;

  for (const [i, tier] of CASCADE[decision.model].entries()) {
    // El await es obligatorio: sin él se evaluaría `!Promise`, que siempre es
    // false, y la cascada intentaría niveles apagados o sin ID configurado.
    if (!(await tierEnabled(tier))) continue;

    const aiReply = await generateForTier(tier, fullSystemPrompt, input.history, {
      reason: decision.reason,
      // El orquestador lo sabe ANTES de llamar, a partir del índice en el
      // array de cascada — nunca se infiere después del hecho a partir de
      // éxito/fracaso.
      fallback: i > 0,
      matchId: input.matchId,
      userId: input.userId,
    });

    // Mismo filtro que ya corre sobre los mensajes de usuarios reales
    // (contentFilter.ts) — corre DENTRO del loop, en cada intento, no una
    // sola vez al final: si un nivel genera algo que el filtro rechaza, el
    // siguiente nivel de la cascada todavía debe poder intentarlo antes de
    // caer a la plantilla (si no, un rechazo en Sol saltaría directo a la
    // plantilla en vez de darle su oportunidad a Sonnet/Haiku).
    if (aiReply && !(await detectViolation(aiReply, { allowedPhone: input.allowedPhone }))) {
      return stripEmDashes(aiReply);
    }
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
