import { InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import type { NpcRelationship } from "@prisma/client";
import { prisma } from "./prisma";
import { client, recordAiUsage, extractJsonBlock } from "./bedrock";
import { getStringSetting } from "./settings";

/**
 * Estado dinámico del personaje con cada persona.
 *
 * Resuelve dos cosas a la vez, con una sola llamada de IA:
 *
 * 1. MEMORIA MÁS ALLÁ DE LA VENTANA. Antes el personaje solo veía los últimos
 *    10 mensajes, así que "llevamos semanas hablando" era mentira: no recordaba
 *    nada anterior. Ahora lo viejo se comprime en un resumen que se inyecta en
 *    el prompt, y solo lo reciente viaja textual. La conversación puede crecer
 *    sin límite sin que el costo por respuesta crezca con ella.
 *
 * 2. NIVELES POR PERSONA. La confianza es de la pareja (personaje, persona), no
 *    del personaje: ganársela una vez no puede abrírsela a todo el mundo.
 *
 * Se recalcula cada REFRESH_EVERY mensajes nuevos, no en cada uno: leer la
 * conversación entera en cada respuesta multiplicaría el costo sin cambiar casi
 * nada, porque la confianza no se mueve de golpe.
 */

// Cada cuántos mensajes nuevos se refresca. Bajarlo hace el estado más
// reactivo y más caro; subirlo, al revés.
const REFRESH_EVERY = 15;

// Cuántos mensajes recientes van textuales al prompt. Antes eran 10 y era TODA
// la memoria; ahora son solo la ventana corta encima del resumen, así que
// pueden ser más sin que se pierda lo anterior.
export const RECENT_WINDOW = 20;

const SYSTEM_PROMPT = `Eres un analista de relaciones que mantiene el estado de una conversación entre un personaje y una persona real en una app de citas. Recibes el resumen previo (si existe) y los mensajes nuevos desde entonces.

Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional ni bloques de código:
{"summary": string, "keyFacts": string[], "promises": string[], "trust": number, "interest": number, "comfort": number}

Reglas:
- "summary": reescribe el resumen COMPLETO de la relación integrando lo nuevo, en español, máximo 1200 caracteres. No es un registro de mensajes: es qué ha pasado entre ellos, en qué punto están y qué importa recordar. Sustituye al resumen anterior, así que no puede perder nada esencial de él.
- "keyFacts": hechos concretos sobre la PERSONA REAL que no se deben olvidar (trabajo, familia, ciudad, planes, gustos, cosas que le pasaron). Frases cortas. Máximo 20, priorizando lo más reciente y lo más definitorio.
- "promises": cosas que el PERSONAJE dijo que haría y todavía no ha cumplido ("mañana te cuento cómo me fue", "te mando la foto"). Quita las que ya se cumplieron en los mensajes nuevos. Máximo 10. Si no hay ninguna, array vacío.
- "trust", "interest", "comfort": enteros de 0 a 100, el estado NUEVO tras los mensajes nuevos.
  - trust: cuánto se ha abierto la persona y qué tan segura se siente el personaje con ella. Sube con conversación sostenida, reciprocidad, que comparta cosas personales y que respete los límites. BAJA con insistencia, grosería, presión, mensajes sexuales no correspondidos o intentos de sacarle datos.
  - interest: cuánto le interesa al personaje seguir hablando con esa persona.
  - comfort: cuánta cercanía y soltura hay al hablar.
- Los tres pueden BAJAR. Devolver siempre números más altos que los anteriores sería un contador de mensajes disfrazado, no un estado.
- Muévelos de forma gradual: como máximo 15 puntos respecto al valor anterior en un solo refresco, salvo que haya pasado algo claramente grave (entonces puede bajar más).
- No inventes hechos que no estén en los mensajes.`;

export interface RelationshipSnapshot {
  trust: number;
  interest: number;
  comfort: number;
  summary: string | null;
  keyFacts: string[];
  promises: string[];
  phoneSharedAt: Date | null;
}

/** Crea la fila si no existe. Es el único punto que la materializa. */
export async function getOrCreateRelationship(
  npcUserId: string,
  realUserId: string
): Promise<NpcRelationship> {
  return prisma.npcRelationship.upsert({
    where: { npcUserId_realUserId: { npcUserId, realUserId } },
    create: { npcUserId, realUserId },
    update: {},
  });
}

/**
 * ¿Puede el personaje entregar su número a esta persona?
 *
 * La decisión es determinista y vive en código, no en el prompt: al modelo se
 * le dice si está permitido o no, y él solo elige CÓMO decirlo. Dejar que la IA
 * decidiera si ya "confía lo suficiente" haría el comportamiento imposible de
 * auditar y trivial de manipular con un mensaje insistente.
 */
export function canSharePhone(
  relationship: Pick<NpcRelationship, "trust" | "phoneSharedAt">,
  npcProfile: { contactPhone: string | null; phoneTrustThreshold: number }
): boolean {
  if (!npcProfile.contactPhone) return false;
  // Ya se entregó: se puede repetir sin volver a evaluar nada.
  if (relationship.phoneSharedAt) return true;
  return relationship.trust >= npcProfile.phoneTrustThreshold;
}

/**
 * Bloque que se añade al system prompt con el estado de ESTA relación.
 * Es lo que convierte la tabla en comportamiento observable.
 */
export function buildRelationshipPromptBlock(
  relationship: RelationshipSnapshot,
  options: { canSharePhone: boolean; phone: string | null }
): string {
  const parts: string[] = ["\n\nContexto de tu relación con esta persona en concreto:"];

  if (relationship.summary) {
    parts.push(`- Lo que ha pasado entre ustedes hasta ahora: ${relationship.summary}`);
  }
  if (relationship.keyFacts.length > 0) {
    parts.push(`- Lo que sabes de ella: ${relationship.keyFacts.join("; ")}.`);
  }
  if (relationship.promises.length > 0) {
    // Va explícito y con instrucción, no como dato suelto: una promesa que se
    // recuerda pero no se cumple es peor que no recordarla.
    parts.push(
      `- Le prometiste algo que aún no cumples: ${relationship.promises.join("; ")}. Cúmplelo cuando venga a cuento, sin que te lo tenga que recordar.`
    );
  }

  parts.push(
    `- Nivel de confianza contigo: ${relationship.trust}/100. Interés: ${relationship.interest}/100. Cercanía: ${relationship.comfort}/100. Ajusta tu tono a eso: con poca confianza eres más reservada y no compartes cosas íntimas; con mucha, te sueltas y te abres más.`
  );

  if (options.canSharePhone && options.phone) {
    parts.push(
      `- Ya le tienes suficiente confianza como para darle tu número si te lo pide: ${options.phone}. Dalo con naturalidad cuando surja, no lo ofrezcas de la nada ni lo repitas sin motivo.`
    );
  } else {
    parts.push(
      "- Todavía NO le darías tu número de teléfono. Si te lo pide, esquívalo con cariño y sin sonar cortante (que prefieres seguir hablando por acá un poco más), nunca digas que hay una regla, un sistema ni un nivel de confianza."
    );
  }

  return parts.join("\n");
}

interface SummaryResult {
  summary: string;
  keyFacts: string[];
  promises: string[];
  trust: number;
  interest: number;
  comfort: number;
}

function clamp(value: unknown, fallback: number): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(0, Math.min(100, Math.round(parsed)));
}

/**
 * Refresca resumen y niveles si ya pasaron suficientes mensajes nuevos.
 *
 * Se llama en segundo plano (void) tras responder: nunca debe añadir latencia a
 * la respuesta del personaje. Si falla, se marca y se reintenta en el siguiente
 * mensaje — el estado viejo sigue sirviendo mientras tanto.
 */
export async function refreshRelationshipIfDue(
  npcUserId: string,
  realUserId: string,
  matchId: string
): Promise<void> {
  if (!client) return;

  try {
    const relationship = await getOrCreateRelationship(npcUserId, realUserId);

    const newMessages = await prisma.message.findMany({
      where: {
        matchId,
        ...(relationship.summarizedUpTo ? { createdAt: { gt: relationship.summarizedUpTo } } : {}),
      },
      orderBy: { createdAt: "asc" },
    });

    if (newMessages.length < REFRESH_EVERY) return;

    const transcript = newMessages
      .map((message) => {
        const who = message.senderId === npcUserId ? "PERSONAJE" : "PERSONA";
        // Mismo criterio que el historial del chat: del humano se lee la
        // versión en español si la traducción existe.
        const text = message.senderId === npcUserId ? message.body : (message.translatedBody ?? message.body);
        return `${who}: ${text}`;
      })
      .join("\n");

    const userPrompt = [
      relationship.summary ? `Resumen previo:\n${relationship.summary}` : "No hay resumen previo: es el comienzo.",
      `Hechos que ya sabías: ${relationship.keyFacts.join("; ") || "ninguno"}`,
      `Promesas pendientes: ${relationship.promises.join("; ") || "ninguna"}`,
      `Niveles actuales — trust ${relationship.trust}, interest ${relationship.interest}, comfort ${relationship.comfort}`,
      `\nMensajes nuevos:\n${transcript}`,
    ].join("\n");

    const modelId = await getStringSetting("bedrock_model_id");
    if (!modelId) return;

    const response = await client.send(
      new InvokeModelCommand({
        modelId,
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify({
          anthropic_version: "bedrock-2023-05-31",
          max_tokens: 1500,
          system: SYSTEM_PROMPT,
          messages: [{ role: "user", content: userPrompt }],
        }),
      })
    );

    const payload = JSON.parse(new TextDecoder().decode(response.body));
    void recordAiUsage("npc_relationship_summary", modelId, payload.usage, { matchId, userId: realUserId });

    const parsed = extractJsonBlock(payload.content?.[0]?.text ?? "") as Partial<SummaryResult> | null;
    if (!parsed || typeof parsed.summary !== "string" || !parsed.summary.trim()) {
      await prisma.npcRelationship.update({
        where: { id: relationship.id },
        data: { lastSummaryFailed: true },
      });
      return;
    }

    const lastMessage = newMessages[newMessages.length - 1];

    await prisma.npcRelationship.update({
      where: { id: relationship.id },
      data: {
        summary: parsed.summary.trim().slice(0, 1500),
        keyFacts: Array.isArray(parsed.keyFacts)
          ? parsed.keyFacts.filter((fact): fact is string => typeof fact === "string").slice(0, 20)
          : relationship.keyFacts,
        promises: Array.isArray(parsed.promises)
          ? parsed.promises.filter((item): item is string => typeof item === "string").slice(0, 10)
          : relationship.promises,
        trust: clamp(parsed.trust, relationship.trust),
        interest: clamp(parsed.interest, relationship.interest),
        comfort: clamp(parsed.comfort, relationship.comfort),
        summarizedUpTo: lastMessage.createdAt,
        summarizedCount: relationship.summarizedCount + newMessages.length,
        lastSummaryFailed: false,
      },
    });
  } catch (err) {
    // Se llama con void desde el camino de respuesta: una promesa rechazada sin
    // capturar mataría el proceso entero de Node.
    console.error("refreshRelationshipIfDue failed", err);
  }
}
