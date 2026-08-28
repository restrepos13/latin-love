import { describe, expect, it } from "vitest";
import { cupidoIaResponseSchema, expandTipRequestSchema, expandTipResponseSchema } from "./cupidoIa.schemas";

const VALID_RESULT = {
  headline: "Hay buena química",
  description: "Comparten intereses reales, no solo la ubicación.",
  tips: [
    "Pregúntale por su último viaje a la costa",
    "Menciona que a ti también te gusta el senderismo",
    "Propón un plan concreto para el fin de semana",
  ],
};

describe("cupidoIaResponseSchema", () => {
  it("accepts a valid headline/description/tips shape", () => {
    expect(cupidoIaResponseSchema.safeParse(VALID_RESULT).success).toBe(true);
  });

  it("rejects a tips array with fewer than 3 items", () => {
    const result = cupidoIaResponseSchema.safeParse({ ...VALID_RESULT, tips: ["one", "two"] });
    expect(result.success).toBe(false);
  });

  it("rejects a tips array with more than 3 items", () => {
    const result = cupidoIaResponseSchema.safeParse({ ...VALID_RESULT, tips: [...VALID_RESULT.tips, "four"] });
    expect(result.success).toBe(false);
  });

  it("rejects a non-string tip", () => {
    const result = cupidoIaResponseSchema.safeParse({ ...VALID_RESULT, tips: [1, 2, 3] });
    expect(result.success).toBe(false);
  });

  it("rejects a missing headline", () => {
    const { headline: _headline, ...withoutHeadline } = VALID_RESULT;
    const result = cupidoIaResponseSchema.safeParse(withoutHeadline);
    expect(result.success).toBe(false);
  });

  it("rejects an empty description", () => {
    const result = cupidoIaResponseSchema.safeParse({ ...VALID_RESULT, description: "" });
    expect(result.success).toBe(false);
  });
});

describe("expandTipResponseSchema", () => {
  it("accepts a valid text", () => {
    expect(expandTipResponseSchema.safeParse({ text: "Explicación más larga del tip." }).success).toBe(true);
  });

  it("rejects an empty text", () => {
    expect(expandTipResponseSchema.safeParse({ text: "" }).success).toBe(false);
  });

  it("rejects a missing text field", () => {
    expect(expandTipResponseSchema.safeParse({}).success).toBe(false);
  });
});

describe("expandTipRequestSchema", () => {
  it("accepts a tip without context", () => {
    expect(expandTipRequestSchema.safeParse({ tip: "Cuéntale un detalle concreto de tu bio" }).success).toBe(true);
  });

  it("accepts a tip with context", () => {
    const result = expandTipRequestSchema.safeParse({ tip: "Agrega una foto de viaje", context: "Mejora mi perfil" });
    expect(result.success).toBe(true);
  });

  it("rejects an empty tip", () => {
    expect(expandTipRequestSchema.safeParse({ tip: "" }).success).toBe(false);
  });

  it("rejects a missing tip", () => {
    expect(expandTipRequestSchema.safeParse({ context: "algo" }).success).toBe(false);
  });
});
