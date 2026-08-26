// Precios investigados el 2026-08-26 (Bedrock, on-demand, no batch). Si se
// agrega otro modelo más adelante y no está en esta tabla, estimateCost
// devuelve costo 0 en vez de reventar — hay que actualizar la tabla a mano,
// no hay forma de calcularlo sin el precio real.
interface ModelPricing {
  inputPer1kUsd: number;
  outputPer1kUsd: number;
}

const PRICING: Record<string, ModelPricing> = {
  "us.anthropic.claude-haiku-4-5-20251001-v1:0": { inputPer1kUsd: 0.001, outputPer1kUsd: 0.005 },
};

export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const pricing = PRICING[model];
  if (!pricing) return 0;
  return (inputTokens / 1000) * pricing.inputPer1kUsd + (outputTokens / 1000) * pricing.outputPer1kUsd;
}
