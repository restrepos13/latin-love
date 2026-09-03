import crypto from "crypto";
import type { Match, NpcHandoff, NpcProfile, NpcRelationship } from "@prisma/client";
import { prisma } from "./prisma";
import { forceSummarizeRelationship } from "./npcRelationship";
import { reportError } from "./reportError";
import { env } from "../config/env";

/**
 * Traspaso de la conversación a otro sistema, en el momento exacto en que el
 * personaje comparte su número — sea porque lo ofreció por confianza o porque
 * se lo pidieron, acá ya no importa cuál: el código que llama a esto ya
 * comprobó que el número salió de verdad en un mensaje real (ver
 * npc.service.ts). Un registro por relación, para siempre — @unique en
 * relationshipId es lo que evita traspasar la misma pareja dos veces.
 *
 * La entrega real (POST al endpoint externo) vive en npcHandoffScheduler.ts:
 * acá solo se arma el paquete y se encola. Nunca debe romper la entrega del
 * mensaje al usuario, que para cuando esto se llama ya salió.
 */
export async function enqueueHandoffIfNeeded(
  relationship: Pick<NpcRelationship, "id" | "npcUserId" | "realUserId">,
  npcProfile: Pick<NpcProfile, "contactPhone" | "archetype" | "saraCharacterCode">,
  match: Pick<Match, "id">
): Promise<void> {
  try {
    const existing = await prisma.npcHandoff.findUnique({ where: { relationshipId: relationship.id } });
    if (existing) return;

    // El resumen periódico solo se refresca cada REFRESH_EVERY mensajes — el
    // momento de compartir el número es justo el que más necesita estar al
    // día, no uno desactualizado hasta por REFRESH_EVERY-1 mensajes.
    await forceSummarizeRelationship(relationship.npcUserId, relationship.realUserId, match.id);

    const [fresh, npcProfileRow, realProfile] = await Promise.all([
      prisma.npcRelationship.findUniqueOrThrow({ where: { id: relationship.id } }),
      prisma.profile.findUnique({ where: { userId: relationship.npcUserId }, select: { name: true } }),
      prisma.profile.findUnique({
        where: { userId: relationship.realUserId },
        select: { name: true, city: true, country: true, primaryLanguage: true },
      }),
    ]);

    // Payload interno — no es el contrato del sistema externo (ese todavía no
    // existe). Cuando llegue el endpoint real, el adaptador que lo llame vive
    // en npcHandoffScheduler.ts, sin tocar cómo se arma esto.
    const payload = {
      npc: {
        name: npcProfileRow?.name ?? null,
        archetype: npcProfile.archetype ?? null,
        characterCode: npcProfile.saraCharacterCode ?? null,
      },
      realUser: {
        id: relationship.realUserId,
        name: realProfile?.name ?? null,
        city: realProfile?.city ?? null,
        country: realProfile?.country ?? null,
        primaryLanguage: realProfile?.primaryLanguage ?? null,
      },
      contactPhoneShared: npcProfile.contactPhone,
      trust: fresh.trust,
      interest: fresh.interest,
      comfort: fresh.comfort,
      summary: fresh.summary,
      keyFacts: fresh.keyFacts,
      promises: fresh.promises,
      sharedAt: new Date().toISOString(),
    };

    await prisma.npcHandoff.create({
      data: {
        relationshipId: relationship.id,
        matchId: match.id,
        npcUserId: relationship.npcUserId,
        realUserId: relationship.realUserId,
        payload,
      },
    });
  } catch (err) {
    // Falla acá, nunca debe verse desde afuera: el mensaje que compartió el
    // número ya se le mandó al usuario antes de llegar a este punto.
    reportError(err, { source: "npcHandoff.enqueue", userId: relationship.realUserId });
  }
}

// Forma del JSON armado arriba — Prisma tipa la columna `payload` como
// `Prisma.JsonValue` (básicamente `unknown`), así que esto es lo único que
// nos protege de un campo movido/renombrado por error entre las dos mitades
// de este archivo.
interface StoredHandoffPayload {
  npc?: { name?: string | null; archetype?: string | null; characterCode?: string | null } | null;
  realUser?: {
    id?: string | null;
    name?: string | null;
    city?: string | null;
    country?: string | null;
    primaryLanguage?: string | null;
  } | null;
  contactPhoneShared?: string | null;
  trust?: number;
  interest?: number;
  comfort?: number;
  summary?: string | null;
  keyFacts?: string[];
  promises?: string[];
}

// Contrato externo v1 — lo que de verdad recibe Sara, ya sea por el webhook
// (npcHandoffScheduler.ts) o por el endpoint de consulta
// (modules/integrations/sara.router.ts). Las dos vías usan esta MISMA
// función a propósito: si se armaran por separado, un día se desincronizan
// sin que nada lo note hasta que Sara reciba dos formas distintas del mismo
// evento según cómo lo haya obtenido.
//
// Nunca cambiar la forma de un campo ya publicado acá — un cambio
// incompatible es "version: 2", no una edición silenciosa de v1.
export interface ConversationHandoffV1 {
  event_type: "conversation.handoff.created";
  version: 1;
  handoff_id: string;
  created_at: string;
  // Presente y en `true` únicamente en un envío manual de prueba (ver
  // POST /admin/handoffs/:id/send-test) — ausente en cualquier traspaso real,
  // nunca `false` explícito. A pedido del equipo de Sara: así su lado puede
  // distinguir la primera prueba end-to-end de un evento real sin necesitar
  // un ambiente de staging aparte.
  test?: true;
  // Alias planos de npc.external_id/user.external_id — confirmado por prueba
  // de conectividad real (2026-09-03) que el endpoint de Sara los exige en
  // la raíz del payload con estos nombres exactos ("handoff_id,
  // externalUserId y characterCode son obligatorios"), además de (no en vez
  // de) la forma anidada de abajo. Mismo valor, dos rutas de acceso.
  externalUserId: string;
  characterCode: string;
  npc: { external_id: string; name: string | null; archetype: string | null };
  user: {
    external_id: string;
    name: string | null;
    city: string | null;
    country: string | null;
    primary_language: string | null;
  };
  context: {
    trust: number;
    interest: number;
    comfort: number;
    summary: string | null;
    key_facts: string[];
    promises: string[];
    contact_phone_shared: string | null;
  };
}

export function buildHandoffContract(
  handoff: Pick<NpcHandoff, "externalId" | "npcUserId" | "realUserId" | "createdAt"> & { payload: unknown },
  options?: { test?: boolean }
): ConversationHandoffV1 {
  // safeParse-por-campo no aplica acá (esto no viene de afuera, lo escribimos
  // nosotros mismos arriba) — el chequeo real es defensivo: un valor JSON
  // corrupto o de una forma vieja nunca debe tirar un 500 acá, solo entregar
  // huecos en vez del dato real.
  const payload = (handoff.payload ?? {}) as StoredHandoffPayload;

  return {
    event_type: "conversation.handoff.created",
    version: 1,
    // externalId (UUIDv4), NUNCA la PK interna `id` (cuid) — un cuid trae
    // timestamp/contador/huella de proceso codificados adentro, así que
    // conocer uno real filtra pistas sobre los IDs de filas vecinas. Ver el
    // comentario del campo en schema.prisma.
    handoff_id: handoff.externalId,
    ...(options?.test ? { test: true as const } : {}),
    created_at: handoff.createdAt.toISOString(),
    externalUserId: handoff.realUserId,
    // El código de 8 dígitos que Sara asigna por personaje (ver
    // NpcProfile.saraCharacterCode) — nunca handoff.npcUserId (nuestro cuid
    // interno, que Sara ya rechazó una vez con "characterCode debe ser 8
    // dígitos"). Vacío si el personaje todavía no tiene código asignado: eso
    // debe fallar la entrega con un error claro, no adivinar un valor.
    characterCode: payload.npc?.characterCode ?? "",
    npc: {
      external_id: handoff.npcUserId,
      name: payload.npc?.name ?? null,
      archetype: payload.npc?.archetype ?? null,
    },
    user: {
      external_id: handoff.realUserId,
      name: payload.realUser?.name ?? null,
      city: payload.realUser?.city ?? null,
      country: payload.realUser?.country ?? null,
      primary_language: payload.realUser?.primaryLanguage ?? null,
    },
    context: {
      trust: payload.trust ?? 0,
      interest: payload.interest ?? 0,
      comfort: payload.comfort ?? 0,
      summary: payload.summary ?? null,
      key_facts: Array.isArray(payload.keyFacts) ? payload.keyFacts : [],
      promises: Array.isArray(payload.promises) ? payload.promises : [],
      contact_phone_shared: payload.contactPhoneShared ?? null,
    },
  };
}

// El tick que consume la cola procesa su lote EN SECUENCIA (ver
// npcHandoffScheduler.ts) y solo agenda el siguiente tick cuando termina —
// sin este timeout, un extremo lento (no hace falta que sea malicioso, basta
// con que esté sobrecargado o mantenga la conexión abierta sin cerrar la
// respuesta) podía colgar el fetch() indefinidamente y frenar TODA la cola,
// no solo esa fila.
const SEND_TIMEOUT_MS = 10_000;

export interface DeliverHandoffResult {
  conversationCode: string | null;
}

export interface HandoffDeliveryError extends Error {
  statusCode: number;
  /** ms a esperar antes del próximo intento, si el header Retry-After lo especificó. */
  retryAfterMs?: number;
}

// El header puede venir como segundos ("120") o como fecha HTTP absoluta
// (RFC 7231) — se soportan las dos formas, cualquier otra cosa se ignora en
// vez de romper la entrega por un header mal formado.
export function parseRetryAfterMs(header: string | null): number | undefined {
  if (!header) return undefined;
  const asSeconds = Number(header);
  if (Number.isFinite(asSeconds) && asSeconds >= 0) return asSeconds * 1000;
  const asDate = Date.parse(header);
  if (!Number.isNaN(asDate)) return Math.max(0, asDate - Date.now());
  return undefined;
}

// Única función que de verdad le habla a Sara por HTTP — la usan tanto el
// scheduler (entrega automática) como POST /admin/handoffs/:id/send-test
// (prueba manual bajo demanda), para que las dos vías firmen y armen headers
// exactamente igual en vez de mantener la lógica por separado.
export async function deliverHandoffContract(
  url: string,
  contract: ConversationHandoffV1
): Promise<DeliverHandoffResult> {
  // Se firma el string exacto que se manda, no el objeto — si se
  // reserializara el body dentro de fetch, un orden de claves distinto
  // (aunque el JSON sea "igual") produciría una firma que no coincide con lo
  // que Sara recibe.
  const body = JSON.stringify(contract);

  const signature = env.HANDOFF_WEBHOOK_SIGNING_SECRET
    ? crypto.createHmac("sha256", env.HANDOFF_WEBHOOK_SIGNING_SECRET).update(body).digest("hex")
    : null;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Handoff-Id": contract.handoff_id,
      "X-Correlation-Id": contract.handoff_id,
      ...(env.HANDOFF_API_KEY ? { Authorization: `Bearer ${env.HANDOFF_API_KEY}` } : {}),
      // Formato propuesto a Sara, mismo criterio que usa GitHub para sus
      // webhooks — si su equipo prefiere otro nombre/formato de header,
      // ajustar acá y en backend/docs/sara-integration.md, en un solo lugar.
      ...(signature ? { "X-LatinLove-Signature": `sha256=${signature}` } : {}),
    },
    body,
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });

  if (!response.ok) {
    const err = new Error(`Handoff endpoint respondió ${response.status}`) as HandoffDeliveryError;
    err.statusCode = response.status;
    // Sara puede responder 409 "handoff_in_progress" con Retry-After cuando
    // dos reintentos simultáneos llegan mientras todavía está creando la
    // conversación — no es un fallo, es "todavía no, esperá esto". Se
    // captura acá aunque solo el 409 lo necesite hoy: cualquier proveedor
    // externo puede mandar el mismo header en un 429/503, y esto ya queda
    // listo para respetarlo sin tener que volver a tocar esta función.
    const retryAfterMs = parseRetryAfterMs(response.headers.get("retry-after"));
    if (retryAfterMs !== undefined) err.retryAfterMs = retryAfterMs;
    throw err;
  }

  // La respuesta de Sara es best-effort de leer: si no es JSON, o no trae
  // conversationCode, la entrega igual se cuenta como éxito (ya respondió
  // 2xx) — esto solo intenta capturar el dato si está, nunca convierte su
  // ausencia en un error.
  let conversationCode: string | null = null;
  try {
    const data = (await response.json()) as { conversationCode?: unknown };
    if (typeof data.conversationCode === "string") conversationCode = data.conversationCode;
  } catch {
    // Respuesta 2xx sin body JSON válido — no es un fallo de la entrega.
  }

  return { conversationCode };
}
