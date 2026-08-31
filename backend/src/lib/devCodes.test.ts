import { describe, expect, it } from "vitest";
import { shouldExposeDevCodes } from "./devCodes";

describe("shouldExposeDevCodes", () => {
  it("exposes codes only with the explicit flag outside production", () => {
    expect(shouldExposeDevCodes("true", "development")).toBe(true);
    expect(shouldExposeDevCodes("true", "test")).toBe(true);
  });

  // El caso exacto que se filtró en producción: NODE_ENV ausente (el schema le
  // pone "development" por defecto) y ninguna variable de exposición puesta.
  // Antes esto daba true y devolvía el código de reset a cualquiera.
  it("stays closed when the flag is missing, whatever NODE_ENV says", () => {
    expect(shouldExposeDevCodes(undefined, "development")).toBe(false);
    expect(shouldExposeDevCodes(undefined, "production")).toBe(false);
    expect(shouldExposeDevCodes(undefined, "")).toBe(false);
  });

  it("never exposes codes in production, even if the flag is set", () => {
    expect(shouldExposeDevCodes("true", "production")).toBe(false);
  });

  // Nada de valores "casi verdaderos": solo la cadena exacta abre la puerta.
  it("requires the literal string true", () => {
    for (const value of ["TRUE", "True", "1", "yes", "on", " true", "false", ""]) {
      expect(shouldExposeDevCodes(value, "development")).toBe(false);
    }
  });
});
