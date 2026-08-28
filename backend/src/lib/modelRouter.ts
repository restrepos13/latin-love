import { z } from "zod";
import { InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import { env, bedrockEnabled } from "../config/env";
import { client, recordAiUsage, extractJsonBlock, type NpcChatTurn } from "./bedrock";

export interface RouterDecision {
  model: "haiku" | "sonnet" | "sol";
  complexity: "simple" | "normal" | "complex";
  reason: string;
}

// Decisión segura ante cualquier fallo del router (Bedrock deshabilitado,
// JSON inválido, enum inválido, etc.) — cae al nivel más barato/disponible en
// vez de arriesgarse a rutear a un modelo que podría no estar disponible.
const SAFE_DEFAULT_DECISION: RouterDecision = {
  model: "haiku",
  complexity: "simple",
  reason: "router_fallback",
};

const routerDecisionSchema = z.object({
  model: z.enum(["haiku", "sonnet", "sol"]),
  complexity: z.enum(["simple", "normal", "complex"]),
  reason: z.string(),
});

// Función PURA: sin llamadas de red — se testea directo con strings literales
// (mismo patrón que applyChronotypeAdjustment en npc.service.ts). Cae al
// default seguro ante CUALQUIER fallo (raw nulo, JSON inválido, o JSON válido
// que no matchea el schema) — nunca lanza. Usa extractJsonBlock (bedrock.ts)
// en vez de JSON.parse directo: confirmado en vivo que Haiku a veces envuelve
// la clasificación en ```json...``` pese a la instrucción del prompt de no
// hacerlo — sin esto, esa respuesta (perfectamente válida) caía siempre al
// default "haiku", anulando el routing en silencio.
export function parseRouterDecision(raw: string | null): RouterDecision {
  if (!raw) return SAFE_DEFAULT_DECISION;

  const parsed = extractJsonBlock(raw);
  if (!parsed) return SAFE_DEFAULT_DECISION;

  const result = routerDecisionSchema.safeParse(parsed);
  return result.success ? result.data : SAFE_DEFAULT_DECISION;
}

// Deja claro, en español y de forma breve, que quien responde acá es un
// clasificador de complejidad, no el personaje del chat — pide únicamente el
// objeto JSON de vuelta, sin nada más, para que parseRouterDecision pueda
// parsear la respuesta directo sin lógica de extracción adicional.
const ROUTER_SYSTEM_PROMPT = `Eres un clasificador automático de complejidad de mensajes para el chat de una app de citas — NO eres el personaje que está conversando, solo decides con qué nivel de modelo conviene responder. Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional, sin explicación fuera del JSON y sin bloques de código, con este formato exacto:
{"model": "haiku"|"sonnet"|"sol", "complexity": "simple"|"normal"|"complex", "reason": string}

Guía:
- "haiku"/"simple": saludos, mensajes cortos, charla casual sin carga emocional, preguntas directas y simples.
- "sonnet"/"normal": mensajes con algo de matiz emocional, humor, ironía o profundidad personal moderada.
- "sol"/"complex": mensajes emocionalmente cargados, conflictivos, ambiguos o vulnerables, que requieren tacto y razonamiento cuidadoso para responder bien.
- "reason": una frase corta en español explicando por qué elegiste ese nivel.
No incluyas nada más que el objeto JSON — ni antes ni después.`;

function buildClassificationUserContent(message: string, history: NpcChatTurn[]): string {
  const contextText = history
    .map((turn) => `${turn.role === "npc" ? "Ella" : "Usuario"}: ${turn.content}`)
    .join("\n");
  return contextText
    ? `Contexto reciente de la conversación (más antiguo primero):\n${contextText}\n\nMensaje a clasificar: "${message}"`
    : `Mensaje a clasificar: "${message}"`;
}

// Wrapper impuro: si Bedrock no está configurado, devuelve el default seguro
// sin ninguna llamada de red. Si está configurado, clasifica con Haiku (barato,
// y es solo una clasificación, no la respuesta final) y pasa el texto crudo
// por parseRouterDecision. Reusa el mismo cliente de Bedrock que bedrock.ts
// (exportado desde ahí) en vez de crear uno nuevo.
export async function classifyMessageComplexity(
  message: string,
  history: NpcChatTurn[]
): Promise<RouterDecision> {
  if (!bedrockEnabled || !client) return SAFE_DEFAULT_DECISION;

  try {
    const startedAt = Date.now();
    const command = new InvokeModelCommand({
      modelId: env.BEDROCK_MODEL_ID,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        // Solo el objeto JSON de clasificación, nada más — no necesita más que esto.
        max_tokens: 200,
        system: ROUTER_SYSTEM_PROMPT,
        messages: [{ role: "user", content: buildClassificationUserContent(message, history) }],
      }),
    });

    const response = await client.send(command);
    const payload = JSON.parse(new TextDecoder().decode(response.body));
    // Feature distinta de "npc_chat_reply" a propósito — así el costo de
    // clasificar (barato, Haiku, corre en cada turno) se ve separado del
    // costo de generar la respuesta real en el panel de gasto de IA.
    void recordAiUsage("npc_reply_router", env.BEDROCK_MODEL_ID as string, payload.usage, {
      latencyMs: Date.now() - startedAt,
    });
    const text: string | undefined = payload.content?.[0]?.text;
    return parseRouterDecision(text ?? null);
  } catch (err) {
    console.error("classifyMessageComplexity failed", err);
    return SAFE_DEFAULT_DECISION;
  }
}

/**
 * Punto de extensión intencional, no-op por ahora: cuando exista un sistema
 * de memoria/estado de relación (múltiples recuerdos relevantes,
 * contradicciones detectadas entre lo que el usuario dijo antes y ahora,
 * etc.), esas señales deberían poder ajustar acá el nivel que decidió el
 * router antes de generar la respuesta.
 *
 * A propósito NO se agregó una heurística de "mensaje largo → subir de
 * nivel": el router de Haiku ya lee el mensaje completo y clasifica por
 * contenido semántico, así que una regla ciega de longitud de-priorizaría esa
 * señal por una estrictamente peor — un mensaje largo pegado (un screenshot
 * copiado, un desahogo) es común en esta app y no es necesariamente complejo.
 */
export function applyModelOverrides(decision: RouterDecision): RouterDecision {
  return decision;
}
