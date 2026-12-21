import { describe, expect, it } from "vitest";
import { envSchema } from "./env";

// Únicos campos sin default ni optional — el resto del schema no importa
// para estas pruebas, así que se completa lo mínimo para que safeParse llegue
// a evaluar las reglas de HANDOFF_API_KEY/SARA_SERVICE_API_KEY en vez de
// fallar antes por un campo no relacionado.
const REQUIRED_BASE = {
  DATABASE_URL: "postgresql://test",
  JWT_ACCESS_SECRET: "test-access-secret",
  JWT_REFRESH_SECRET: "test-refresh-secret",
  UNSUBSCRIBE_SECRET: "test-unsubscribe-secret",
  STAFF_2FA_PENDING_SECRET: "test-2fa-pending-secret",
};

const LONG_KEY_A = "a".repeat(32);
const LONG_KEY_B = "b".repeat(32);
const LONG_KEY_C = "c".repeat(32);

describe("envSchema — HANDOFF_API_KEY / SARA_SERVICE_API_KEY / HANDOFF_WEBHOOK_SIGNING_SECRET", () => {
  it("accepts all three unset (integration not configured)", () => {
    expect(envSchema.safeParse(REQUIRED_BASE).success).toBe(true);
  });

  it("accepts three distinct keys of sufficient length", () => {
    const result = envSchema.safeParse({
      ...REQUIRED_BASE,
      HANDOFF_API_KEY: LONG_KEY_A,
      SARA_SERVICE_API_KEY: LONG_KEY_B,
      HANDOFF_WEBHOOK_SIGNING_SECRET: LONG_KEY_C,
    });
    expect(result.success).toBe(true);
  });

  it("rejects a HANDOFF_API_KEY shorter than 32 characters", () => {
    const result = envSchema.safeParse({ ...REQUIRED_BASE, HANDOFF_API_KEY: "too-short" });
    expect(result.success).toBe(false);
  });

  it("rejects a SARA_SERVICE_API_KEY shorter than 32 characters", () => {
    const result = envSchema.safeParse({ ...REQUIRED_BASE, SARA_SERVICE_API_KEY: "too-short" });
    expect(result.success).toBe(false);
  });

  it("rejects a HANDOFF_WEBHOOK_SIGNING_SECRET shorter than 32 characters", () => {
    const result = envSchema.safeParse({ ...REQUIRED_BASE, HANDOFF_WEBHOOK_SIGNING_SECRET: "too-short" });
    expect(result.success).toBe(false);
  });

  // El hallazgo real que esto cierra: las tres claves cumplen la misma regla
  // de longitud por separado, así que nada impedía configurar dos (o las
  // tres) con el MISMO valor — eso derrumba el modelo de confianza entre
  // direcciones sin que el arranque avisara.
  it("rejects HANDOFF_API_KEY and SARA_SERVICE_API_KEY being set to the identical value", () => {
    const result = envSchema.safeParse({
      ...REQUIRED_BASE,
      HANDOFF_API_KEY: LONG_KEY_A,
      SARA_SERVICE_API_KEY: LONG_KEY_A,
    });
    expect(result.success).toBe(false);
  });

  it("rejects HANDOFF_WEBHOOK_SIGNING_SECRET colliding with either of the other two", () => {
    const collidesWithHandoff = envSchema.safeParse({
      ...REQUIRED_BASE,
      HANDOFF_API_KEY: LONG_KEY_A,
      HANDOFF_WEBHOOK_SIGNING_SECRET: LONG_KEY_A,
    });
    const collidesWithSara = envSchema.safeParse({
      ...REQUIRED_BASE,
      SARA_SERVICE_API_KEY: LONG_KEY_B,
      HANDOFF_WEBHOOK_SIGNING_SECRET: LONG_KEY_B,
    });
    expect(collidesWithHandoff.success).toBe(false);
    expect(collidesWithSara.success).toBe(false);
  });

  it("does not reject when only one of the three is configured (nothing to collide with)", () => {
    const onlyHandoff = envSchema.safeParse({ ...REQUIRED_BASE, HANDOFF_API_KEY: LONG_KEY_A });
    const onlySara = envSchema.safeParse({ ...REQUIRED_BASE, SARA_SERVICE_API_KEY: LONG_KEY_B });
    const onlySigning = envSchema.safeParse({ ...REQUIRED_BASE, HANDOFF_WEBHOOK_SIGNING_SECRET: LONG_KEY_C });
    expect(onlyHandoff.success).toBe(true);
    expect(onlySara.success).toBe(true);
    expect(onlySigning.success).toBe(true);
  });
});
