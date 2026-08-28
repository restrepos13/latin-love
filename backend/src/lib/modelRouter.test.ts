import { describe, expect, it } from "vitest";
import { applyModelOverrides, classifyMessageComplexity, parseRouterDecision } from "./modelRouter";

describe("parseRouterDecision", () => {
  it("round-trips valid JSON for the haiku tier", () => {
    const raw = JSON.stringify({ model: "haiku", complexity: "simple", reason: "saludo corto" });
    expect(parseRouterDecision(raw)).toEqual({ model: "haiku", complexity: "simple", reason: "saludo corto" });
  });

  it("round-trips valid JSON for the sonnet tier", () => {
    const raw = JSON.stringify({ model: "sonnet", complexity: "normal", reason: "algo de matiz emocional" });
    expect(parseRouterDecision(raw)).toEqual({
      model: "sonnet",
      complexity: "normal",
      reason: "algo de matiz emocional",
    });
  });

  it("round-trips valid JSON for the sol tier", () => {
    const raw = JSON.stringify({ model: "sol", complexity: "complex", reason: "mensaje emocionalmente cargado" });
    expect(parseRouterDecision(raw)).toEqual({
      model: "sol",
      complexity: "complex",
      reason: "mensaje emocionalmente cargado",
    });
  });

  it("extracts the decision when Bedrock wraps it in a ```json code fence (confirmed live behavior)", () => {
    const raw =
      '```json\n{"model": "sol", "complexity": "complex", "reason": "Mensaje emocionalmente cargado con conflicto interno"}\n```';
    expect(parseRouterDecision(raw)).toEqual({
      model: "sol",
      complexity: "complex",
      reason: "Mensaje emocionalmente cargado con conflicto interno",
    });
  });

  it("falls back to the safe default on invalid JSON", () => {
    expect(parseRouterDecision("esto no es JSON{")).toEqual({
      model: "haiku",
      complexity: "simple",
      reason: "router_fallback",
    });
  });

  it("falls back to the safe default when the model enum value is invalid", () => {
    const raw = JSON.stringify({ model: "gpt4", complexity: "simple", reason: "cualquier cosa" });
    expect(parseRouterDecision(raw)).toEqual({
      model: "haiku",
      complexity: "simple",
      reason: "router_fallback",
    });
  });

  it("falls back to the safe default when raw is null", () => {
    expect(parseRouterDecision(null)).toEqual({
      model: "haiku",
      complexity: "simple",
      reason: "router_fallback",
    });
  });
});

describe("applyModelOverrides", () => {
  it("is a no-op that returns its input unchanged", () => {
    const decision = { model: "sonnet", complexity: "normal", reason: "algo de contexto" } as const;
    expect(applyModelOverrides(decision)).toEqual(decision);
    expect(applyModelOverrides(decision)).toBe(decision);
  });
});

describe("classifyMessageComplexity", () => {
  it("returns the safe default immediately when Bedrock isn't configured (no BEDROCK_MODEL_ID in test env)", async () => {
    const decision = await classifyMessageComplexity("Hola, ¿cómo estás?", [
      { role: "user", content: "Hola, ¿cómo estás?" },
    ]);
    expect(decision).toEqual({ model: "haiku", complexity: "simple", reason: "router_fallback" });
  });
});
