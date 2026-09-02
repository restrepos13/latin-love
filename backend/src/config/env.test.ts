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
};

const LONG_KEY_A = "a".repeat(32);
const LONG_KEY_B = "b".repeat(32);

describe("envSchema — HANDOFF_API_KEY / SARA_SERVICE_API_KEY", () => {
  it("accepts both unset (integration not configured)", () => {
    expect(envSchema.safeParse(REQUIRED_BASE).success).toBe(true);
  });

  it("accepts two distinct keys of sufficient length", () => {
    const result = envSchema.safeParse({
      ...REQUIRED_BASE,
      HANDOFF_API_KEY: LONG_KEY_A,
      SARA_SERVICE_API_KEY: LONG_KEY_B,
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

  // El hallazgo real que esto cierra: las dos claves cumplen la misma regla de
  // longitud por separado, así que nada impedía configurarlas con el MISMO
  // valor (un secreto "para Sara" copiado dos veces) — eso derrumba el
  // modelo de confianza en dos direcciones sin que el arranque avisara.
  it("rejects HANDOFF_API_KEY and SARA_SERVICE_API_KEY being set to the identical value", () => {
    const result = envSchema.safeParse({
      ...REQUIRED_BASE,
      HANDOFF_API_KEY: LONG_KEY_A,
      SARA_SERVICE_API_KEY: LONG_KEY_A,
    });
    expect(result.success).toBe(false);
  });

  it("does not reject when only one of the two is configured (nothing to collide with)", () => {
    const onlyHandoff = envSchema.safeParse({ ...REQUIRED_BASE, HANDOFF_API_KEY: LONG_KEY_A });
    const onlySara = envSchema.safeParse({ ...REQUIRED_BASE, SARA_SERVICE_API_KEY: LONG_KEY_B });
    expect(onlyHandoff.success).toBe(true);
    expect(onlySara.success).toBe(true);
  });
});
