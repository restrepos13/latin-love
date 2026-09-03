import { describe, expect, it } from "vitest";
import { buildHandoffContract, parseRetryAfterMs } from "./npcHandoff";

const BASE_ROW = {
  externalId: "550e8400-e29b-41d4-a716-446655440000",
  npcUserId: "npc-user-id",
  realUserId: "real-user-id",
  createdAt: new Date("2026-09-02T14:00:00.000Z"),
};

describe("buildHandoffContract", () => {
  it("builds the full v1 contract from a complete internal payload", () => {
    const contract = buildHandoffContract({
      ...BASE_ROW,
      payload: {
        npc: { name: "María José", archetype: "La Romántica Clásica", characterCode: "47218306" },
        realUser: { id: "real-user-id", name: "Andrés", city: "Bogotá", country: "Colombia", primaryLanguage: "es" },
        contactPhoneShared: "57 3108790168",
        trust: 45,
        interest: 85,
        comfort: 82,
        summary: "Conversación genuina, ritmo relajado.",
        keyFacts: ["Es de Bogotá", "Trabaja en tecnología"],
        promises: [],
      },
    });

    expect(contract).toEqual({
      event_type: "conversation.handoff.created",
      version: 1,
      handoff_id: "550e8400-e29b-41d4-a716-446655440000",
      created_at: "2026-09-02T14:00:00.000Z",
      externalUserId: "real-user-id",
      characterCode: "47218306",
      npc: { external_id: "npc-user-id", name: "María José", archetype: "La Romántica Clásica" },
      user: {
        external_id: "real-user-id",
        name: "Andrés",
        city: "Bogotá",
        country: "Colombia",
        primary_language: "es",
      },
      context: {
        trust: 45,
        interest: 85,
        comfort: 82,
        summary: "Conversación genuina, ritmo relajado.",
        key_facts: ["Es de Bogotá", "Trabaja en tecnología"],
        promises: [],
        contact_phone_shared: "57 3108790168",
      },
    });
  });

  // La columna es Json sin garantía de forma en la base — un valor viejo,
  // corrupto o parcial nunca debe tirar un 500 en el webhook ni en el
  // endpoint de pull, solo entregar huecos en vez del dato real.
  it("degrades gracefully to safe defaults when the stored payload is malformed or empty", () => {
    const contract = buildHandoffContract({ ...BASE_ROW, payload: {} });

    expect(contract.npc).toEqual({ external_id: "npc-user-id", name: null, archetype: null });
    expect(contract.user).toEqual({
      external_id: "real-user-id",
      name: null,
      city: null,
      country: null,
      primary_language: null,
    });
    expect(contract.context).toEqual({
      trust: 0,
      interest: 0,
      comfort: 0,
      summary: null,
      key_facts: [],
      promises: [],
      contact_phone_shared: null,
    });
  });

  it("never throws on a null or non-object payload", () => {
    expect(() => buildHandoffContract({ ...BASE_ROW, payload: null })).not.toThrow();
    expect(() => buildHandoffContract({ ...BASE_ROW, payload: "not an object" })).not.toThrow();
  });

  it("always stamps event_type and version 1, regardless of payload contents", () => {
    const contract = buildHandoffContract({ ...BASE_ROW, payload: { trust: 99 } });
    expect(contract.event_type).toBe("conversation.handoff.created");
    expect(contract.version).toBe(1);
  });

  it("uses the row's own npcUserId/realUserId as external_id, not anything from inside the stored payload", () => {
    // El realUser.id guardado dentro del payload interno es un detalle
    // histórico de cómo se armó — el contrato externo siempre debe anclarse
    // en las columnas propias de la fila, no en lo que haya quedado adentro.
    const contract = buildHandoffContract({
      ...BASE_ROW,
      payload: { realUser: { id: "some-other-stale-id" } },
    });
    expect(contract.user.external_id).toBe("real-user-id");
    expect(contract.npc.external_id).toBe("npc-user-id");
  });

  // Confirmado por prueba real de conectividad (2026-09-03): el endpoint de
  // Sara exige externalUserId en la raíz del contrato, además de (no en vez
  // de) la forma anidada user.external_id.
  it("stamps externalUserId at the top level, mirroring user.external_id", () => {
    const contract = buildHandoffContract({ ...BASE_ROW, payload: {} });
    expect(contract.externalUserId).toBe("real-user-id");
  });

  // characterCode NUNCA debe ser handoff.npcUserId (nuestro cuid interno) —
  // Sara ya lo rechazó una vez con "characterCode debe ser 8 dígitos". Debe
  // venir del código de 8 dígitos que Sara asigna por personaje
  // (NpcProfile.saraCharacterCode, guardado en payload.npc.characterCode).
  it("uses payload.npc.characterCode (Sara's assigned code) for the top-level characterCode, never the internal npcUserId", () => {
    const withCode = buildHandoffContract({
      ...BASE_ROW,
      payload: { npc: { characterCode: "47218306" } },
    });
    expect(withCode.characterCode).toBe("47218306");

    // Sin código asignado todavía: string vacío, no un valor inventado — que
    // la entrega falle con un error claro es preferible a adivinar.
    const withoutCode = buildHandoffContract({ ...BASE_ROW, payload: {} });
    expect(withoutCode.characterCode).toBe("");
  });

  // La razón de existir de esta función: handoff_id debe ser el UUID aleatorio
  // (externalId), nunca la PK interna del registro — un cuid trae
  // timestamp/contador/huella de proceso codificados adentro, así que
  // exponerlo filtraría pistas sobre handoffs vecinos creados por el mismo
  // proceso casi al mismo tiempo (ver el comentario de externalId en
  // schema.prisma).
  it("uses externalId as handoff_id, and would never accidentally fall back to an internal id-shaped value", () => {
    const contract = buildHandoffContract({ ...BASE_ROW, payload: {} });
    expect(contract.handoff_id).toBe(BASE_ROW.externalId);
    expect(contract.handoff_id).not.toMatch(/^c[a-z0-9]{20,}$/); // forma típica de un cuid
  });
});

describe("parseRetryAfterMs", () => {
  it("returns undefined when there is no header", () => {
    expect(parseRetryAfterMs(null)).toBeUndefined();
  });

  it("parses a Retry-After given in seconds", () => {
    expect(parseRetryAfterMs("120")).toBe(120_000);
    expect(parseRetryAfterMs("0")).toBe(0);
  });

  it("parses a Retry-After given as an HTTP date", () => {
    const future = new Date(Date.now() + 30_000).toUTCString();
    const ms = parseRetryAfterMs(future);
    expect(ms).toBeGreaterThan(25_000);
    expect(ms).toBeLessThanOrEqual(30_000);
  });

  it("never returns a negative delay for a date already in the past", () => {
    const past = new Date(Date.now() - 60_000).toUTCString();
    expect(parseRetryAfterMs(past)).toBe(0);
  });

  it("ignores a malformed header instead of throwing", () => {
    expect(() => parseRetryAfterMs("not-a-valid-value")).not.toThrow();
    expect(parseRetryAfterMs("not-a-valid-value")).toBeUndefined();
  });
});
