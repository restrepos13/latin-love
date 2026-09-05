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
  // Precios agregados el 2026-08-28 desde la página de pricing de Bedrock del
  // usuario (tier "In-Region", sin cache, ventana de contexto corta para
  // GPT-5.6 Sol) — sonnetEnabled sigue en false hasta que se habilite el
  // acceso al modelo en la consola, y "sol" hoy corre con
  // openai.gpt-oss-20b-1:0 (sin precio real todavía, cuesta $0 en el panel
  // hasta que se cargue) — este precio queda listo para cuando se use
  // openai.gpt-5.6-sol en su lugar.
  "anthropic.claude-sonnet-5": { inputPer1kUsd: 0.002, outputPer1kUsd: 0.01 },
  "openai.gpt-5.6-sol": { inputPer1kUsd: 0.0044, outputPer1kUsd: 0.022 },
};

export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const pricing = PRICING[model];
  if (!pricing) return 0;
  return (inputTokens / 1000) * pricing.inputPer1kUsd + (outputTokens / 1000) * pricing.outputPer1kUsd;
}

// Para el panel de Gasto de IA: distinguir "de verdad costó $0" de "no
// tenemos precio cargado para este modelo todavía" — sin esto, un modelo
// nuevo sin precio se ve igual que uno gratis.
export function hasPricingFor(model: string): boolean {
  return model in PRICING;
}
