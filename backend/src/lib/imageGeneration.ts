import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import { env, imageGenEnabled } from "../config/env";
import { prisma } from "./prisma";

// Stable Image Ultra vive en us-west-2, no en AWS_REGION (donde vive Haiku/Sonnet/Sol) —
// necesita su propio cliente, aunque reusa las mismas credenciales AWS.
const client = imageGenEnabled
  ? new BedrockRuntimeClient({
      region: env.BEDROCK_IMAGE_REGION,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID as string,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY as string,
      },
    })
  : undefined;

// Enum estricto de la API de Stability en Bedrock — confirmado en vivo que
// "3:4" no es un valor válido y tira ValidationException. Este es el catálogo
// documentado completo, no solo los dos valores probados.
export const IMAGE_ASPECT_RATIOS = ["1:1", "16:9", "21:9", "2:3", "3:2", "4:5", "5:4", "9:16", "9:21"] as const;
export type ImageAspectRatio = (typeof IMAGE_ASPECT_RATIOS)[number];

// Precio fijo por imagen (no por token) según la página de pricing de Bedrock
// para Stable Image Ultra — no encaja en recordAiUsage/estimateCostUsd
// (aiPricing.ts), que asumen costo proporcional a tokens de entrada/salida.
const COST_PER_IMAGE_USD = 0.14;

interface StableImageResponse {
  images?: string[];
  finish_reasons?: (string | null)[];
}

// Nunca lanza: Bedrock apagado, modelo sin acceso, respuesta inesperada o
// bloqueada por el filtro de contenido de Stability devuelven null — el
// llamador (el endpoint DEV) es quien decide qué error mostrarle al dev.
export async function generateImage(prompt: string, aspectRatio: ImageAspectRatio): Promise<string | null> {
  if (!client) return null;

  try {
    const command = new InvokeModelCommand({
      modelId: env.BEDROCK_IMAGE_MODEL_ID,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        prompt,
        mode: "text-to-image",
        aspect_ratio: aspectRatio,
        output_format: "png",
      }),
    });

    const response = await client.send(command);
    const payload: StableImageResponse = JSON.parse(new TextDecoder().decode(response.body));

    void recordImageUsage();

    const image = payload.images?.[0];
    if (!image) {
      console.error("generateImage: respuesta sin imagen", { finishReasons: payload.finish_reasons });
      return null;
    }

    return image;
  } catch (err) {
    console.error("generateImage failed", err);
    return null;
  }
}

// Registro de gasto separado de recordAiUsage (bedrock.ts) porque este costo
// es fijo por imagen, no calculado a partir de inputTokens/outputTokens —
// nunca lanza, es puro registro para el panel de gasto.
async function recordImageUsage(): Promise<void> {
  try {
    await prisma.aiUsageLog.create({
      data: {
        feature: "image_generation",
        model: env.BEDROCK_IMAGE_MODEL_ID as string,
        inputTokens: 0,
        outputTokens: 0,
        estimatedCostUsd: COST_PER_IMAGE_USD,
      },
    });
  } catch (err) {
    console.error("recordImageUsage failed", err);
  }
}
