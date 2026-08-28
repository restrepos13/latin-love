import { describe, expect, it } from "vitest";
import { estimateCostUsd } from "./aiPricing";

const HAIKU_MODEL = "us.anthropic.claude-haiku-4-5-20251001-v1:0";

describe("estimateCostUsd", () => {
  it("computes cost for a known model using real per-1k pricing", () => {
    // 1000 input tokens @ $0.001/1k + 1000 output tokens @ $0.005/1k = $0.006
    const cost = estimateCostUsd(HAIKU_MODEL, 1000, 1000);
    expect(cost).toBeCloseTo(0.006, 6);
  });

  it("returns 0 for zero tokens", () => {
    expect(estimateCostUsd(HAIKU_MODEL, 0, 0)).toBe(0);
  });

  it("returns 0 (not a throw) for an unknown model", () => {
    expect(estimateCostUsd("some-future-model", 5000, 5000)).toBe(0);
  });

  it("weighs output tokens more than input tokens (matches real Bedrock pricing asymmetry)", () => {
    const inputOnly = estimateCostUsd(HAIKU_MODEL, 1000, 0);
    const outputOnly = estimateCostUsd(HAIKU_MODEL, 0, 1000);
    expect(outputOnly).toBeGreaterThan(inputOnly);
  });

  it("computes cost for Claude Sonnet 5 using real per-1k pricing", () => {
    // 1000 input tokens @ $0.002/1k + 1000 output tokens @ $0.01/1k = $0.012
    const cost = estimateCostUsd("anthropic.claude-sonnet-5", 1000, 1000);
    expect(cost).toBeCloseTo(0.012, 6);
  });

  it("computes cost for GPT-5.6 Sol using real per-1k pricing", () => {
    // 1000 input tokens @ $0.0044/1k + 1000 output tokens @ $0.022/1k = $0.0264
    const cost = estimateCostUsd("openai.gpt-5.6-sol", 1000, 1000);
    expect(cost).toBeCloseTo(0.0264, 6);
  });
});
