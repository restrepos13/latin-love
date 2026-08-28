import { z } from "zod";

// Formato compartido por analyzeFlechazo, improveProfile y suggestOpeners en
// backend/src/lib/cupidoIa.ts — un titular + una descripción de una frase +
// exactamente 3 tips accionables, calcado del mockup de Cupido IA. Tupla de 3
// (no un array con .min(3)) porque el mockup siempre muestra exactamente 3
// tips, ni más ni menos.
export const cupidoIaResponseSchema = z.object({
  headline: z.string().min(1),
  description: z.string().min(1),
  tips: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
});

export type CupidoIaResult = z.infer<typeof cupidoIaResponseSchema>;

// Respuesta de expandTip — un solo texto expandido, no el trío
// headline/description/tips de arriba: "Mejora mi perfil" no tiene un match
// al que mandarle un mensaje, así que expandir un tip solo necesita más texto
// para mostrar inline.
export const expandTipResponseSchema = z.object({
  text: z.string().min(1),
});

export type ExpandTipResult = z.infer<typeof expandTipResponseSchema>;

// Body de POST /cupido-ia/expand-tip.
export const expandTipRequestSchema = z.object({
  tip: z.string().trim().min(1).max(1000),
  context: z.string().trim().max(2000).optional(),
});

export type ExpandTipRequestInput = z.infer<typeof expandTipRequestSchema>;
