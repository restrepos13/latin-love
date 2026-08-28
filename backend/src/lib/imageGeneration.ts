import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import { env, imageGenEnabled } from "../config/env";
import { prisma } from "./prisma";
import { client as textClient, recordAiUsage, extractJsonBlock } from "./bedrock";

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
  // Bedrock devuelve la semilla que realmente usó (antes se descartaba).
  // OJO: probado en vivo contra este endpoint, la semilla NO hace la salida
  // determinista — mismo prompt + misma semilla dio dos imágenes distintas, y
  // misma semilla + prompt distinto dio dos personas distintas. Se manda y se
  // devuelve porque es un parámetro documentado de la API, pero no sirve como
  // mecanismo de consistencia de personaje: para eso haría falta image-to-image
  // (campo `image` + `strength`, no implementado acá).
  seeds?: number[];
}

// "filtered" se distingue de "error" a propósito: el filtro de contenido de
// Stability rechaza el prompt y devuelve 200 con finish_reasons
// ["Filter reason: prompt"] y sin imagen — confirmado en vivo. Colapsar eso en
// un error genérico dejaba al dev sin saber que el problema era su texto (y no
// AWS), que es exactamente lo que pasó la primera vez que se usó esto.
export type ImageGenerationResult =
  | { ok: true; image: string; seed: number | null }
  | { ok: false; reason: "filtered" | "error" };

export interface GenerateImageOptions {
  negativePrompt?: string;
  // Rango válido de la API: 0–4294967295. 0 (u omitirlo) = aleatoria.
  seed?: number;
}

// Nunca lanza: Bedrock apagado, modelo sin acceso o cualquier fallo de red
// vuelven como { ok: false } — el llamador (el endpoint DEV) decide qué
// mostrarle al dev.
export async function generateImage(
  prompt: string,
  aspectRatio: ImageAspectRatio,
  options: GenerateImageOptions = {}
): Promise<ImageGenerationResult> {
  if (!client) return { ok: false, reason: "error" };

  const { negativePrompt, seed } = options;

  try {
    const command = new InvokeModelCommand({
      modelId: env.BEDROCK_IMAGE_MODEL_ID,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        prompt,
        // Campo real de la API de Stability — antes no se mandaba, así que un
        // "negative prompt" escrito dentro del prompt principal se leía como
        // algo A INCLUIR en la imagen, no a excluir.
        ...(negativePrompt ? { negative_prompt: negativePrompt } : {}),
        ...(typeof seed === "number" ? { seed } : {}),
        mode: "text-to-image",
        aspect_ratio: aspectRatio,
        output_format: "png",
      }),
    });

    const response = await client.send(command);
    const payload: StableImageResponse = JSON.parse(new TextDecoder().decode(response.body));

    const image = payload.images?.[0];
    if (!image) {
      const reasons = payload.finish_reasons ?? [];
      const wasFiltered = reasons.some((reason) => typeof reason === "string" && reason.includes("Filter"));
      console.error("generateImage: respuesta sin imagen", { finishReasons: reasons });
      // Se registra igual, pero marcado: no está verificado si AWS cobra una
      // petición bloqueada por el filtro, así que dejarla indistinguible de una
      // generación real haría que el panel de gasto mienta en un sentido u
      // otro. Con la marca, el número se puede leer bien en cualquier caso.
      void recordImageUsage(wasFiltered ? "filtered" : "no_image");
      return { ok: false, reason: wasFiltered ? "filtered" : "error" };
    }

    void recordImageUsage();

    return { ok: true, image, seed: payload.seeds?.[0] ?? null };
  } catch (err) {
    console.error("generateImage failed", err);
    return { ok: false, reason: "error" };
  }
}

// Registro de gasto separado de recordAiUsage (bedrock.ts) porque este costo
// es fijo por imagen, no calculado a partir de inputTokens/outputTokens —
// nunca lanza, es puro registro para el panel de gasto.
async function recordImageUsage(reason?: string): Promise<void> {
  try {
    await prisma.aiUsageLog.create({
      data: {
        feature: "image_generation",
        model: env.BEDROCK_IMAGE_MODEL_ID as string,
        inputTokens: 0,
        outputTokens: 0,
        estimatedCostUsd: COST_PER_IMAGE_USD,
        reason,
      },
    });
  } catch (err) {
    console.error("recordImageUsage failed", err);
  }
}

const PROMPT_OPTIMIZER_SYSTEM_PROMPT = `Eres un experto en escribir prompts para Stable Image Ultra (Stability AI). Recibes la descripción de una imagen, que puede venir como JSON estructurado, como lista de campos, o como texto suelto. Tu trabajo es convertirla en un prompt que este modelo entienda bien.

Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional ni bloques de código, con este formato exacto:
{"prompt": string, "negativePrompt": string}

Reglas:
- "prompt": una sola descripción en INGLÉS, en lenguaje natural corrido (frases separadas por comas y puntos), describiendo la imagen como se la describirías a un fotógrafo. NUNCA devuelvas JSON, llaves, comillas de campos ni pares clave-valor dentro de este texto — el modelo de imagen lee el texto literal y la sintaxis lo confunde.
- Máximo 1200 caracteres, y mientras más corto mejor. Este modelo usa dos encoders CLIP con una ventana dura de 77 tokens (~300 caracteres): TODO lo que pase de ahí lo ve solo T5, no CLIP, y cuando los dos encoders "no coinciden" el modelo fusiona sujetos (produce caras o cuerpos mezclados).
- Por eso el ORDEN importa: mete en las primeras ~300 caracteres lo que define la foto — quién es el sujeto, qué hace y dónde. Los detalles finos (textura de piel, imperfecciones de lente, estilo de cámara) van al final, donde perderlos no rompe la imagen.
- Descarta lo redundante, lo que no sea visible en una foto, y los términos meta que no aportan contenido visual ("high resolution", "sharpness", "8k", "quality"). Gastan presupuesto de tokens sin cambiar la imagen.
- "negativePrompt": lista corta separada por comas, en inglés, SOLO con lo que NO debe aparecer. Si la entrada trae un campo tipo "negative_prompt", "avoid", "exclude" o similar, su contenido va ACÁ y nunca dentro de "prompt". Si no hay nada que excluir, devuelve una cadena vacía.
- La complexión SÍ se puede describir: conserva la intención del usuario, solo tradúcela al vocabulario que el modelo acepta. Probado en vivo contra este modelo: "curvy figure" y "hourglass figure" PASAN y producen esa silueta; "voluptuous" y las enumeraciones anatómicas ("full bust", "rounded glutes", "thick thighs") se BLOQUEAN y no devuelven ninguna imagen. Así que si la entrada dice algo como "voluptuous hourglass figure, full bust, wide hips", escríbelo como "curvy hourglass figure" — no lo borres, que es información que el usuario sí quiere. Otras opciones válidas según el caso: "slim", "athletic build", "petite", "full-figured".
- Los rasgos FACIALES (forma de cara, ojos, nariz, labios, pómulos, cejas, pelo, tono y textura de piel) nunca se recortan: son lo que define la identidad del personaje y el modelo los acepta sin problema. Consérvalos completos y ponlos temprano en el prompt.
- Nunca produzcas contenido sexual explícito, ropa interior/desnudez, ni nada que sugiera una persona menor de edad. Si la entrada pide eso, descríbela vestida y en un encuadre normal.
- Si la entrada ofrece VARIAS opciones alternativas para lo mismo (por ejemplo una lista de estilos de foto posibles, o varias poses), elige UNA sola y descríbela de forma concreta. Nunca las mezcles en una misma frase: el modelo de imagen no entiende "o", y pedirle dos encuadres a la vez produce imágenes incoherentes. Ejemplo: si la entrada permite "selfie frontal" o "selfie al espejo", quédate con una y describe explícitamente qué hace con el celular.
- Si la escena implica que la persona se está tomando la foto, di explícitamente que sostiene el celular y cómo (por ejemplo "holding her smartphone up, visible in her hand") — si no se menciona, el modelo suele omitir el celular y la foto deja de parecer una selfie.
- No inventes elementos importantes que la entrada no menciona; sí puedes agregar detalle fotográfico neutro (tipo de luz, lente) si falta.`;

export interface OptimizedImagePrompt {
  prompt: string;
  negativePrompt: string;
}

// Un prompt con sintaxis de JSON (o muy largo) es exactamente el caso que este
// modelo no sabe leer: se le va la ventana de CLIP en llaves, comillas y
// nombres de campo. Se detecta para poder convertirlo automáticamente en vez de
// depender de que el dev se acuerde de apretar un botón — dejar el camino malo
// como predeterminado hacía que el arreglo no arreglara nada en la práctica.
export function looksStructured(text: string): boolean {
  return /^\s*[{[]/.test(text) || /"\s*:\s*"/.test(text) || text.length > 1200;
}

// Convierte una descripción estructurada (JSON de ficha de personaje, lista de
// campos, etc.) en un prompt en lenguaje natural + un negative prompt aparte.
// Existe porque Stable Image Ultra lee el prompt como TEXTO LITERAL: al pegarle
// un JSON, el modelo "ve" las llaves, las comillas y los nombres de los campos,
// y —lo más grave— lee el contenido de un campo "negative_prompt" incrustado
// como cosas que SÍ debe dibujar. Usa el modelo de texto (Haiku, en la región
// AWS_REGION), no el de imagen: son dos clientes distintos a propósito.
// Devuelve null ante cualquier fallo — el llamador decide qué mostrar.
export async function optimizeImagePrompt(rawDescription: string): Promise<OptimizedImagePrompt | null> {
  if (!textClient) return null;

  try {
    const command = new InvokeModelCommand({
      modelId: env.BEDROCK_MODEL_ID,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 1500,
        system: PROMPT_OPTIMIZER_SYSTEM_PROMPT,
        messages: [{ role: "user", content: rawDescription }],
      }),
    });

    const response = await textClient.send(command);
    const payload = JSON.parse(new TextDecoder().decode(response.body));
    void recordAiUsage("image_prompt_optimize", env.BEDROCK_MODEL_ID as string, payload.usage);

    const parsed = extractJsonBlock(payload.content?.[0]?.text ?? "") as Partial<OptimizedImagePrompt> | null;
    if (!parsed || typeof parsed.prompt !== "string" || !parsed.prompt.trim()) return null;

    return {
      prompt: parsed.prompt.trim(),
      negativePrompt: typeof parsed.negativePrompt === "string" ? parsed.negativePrompt.trim() : "",
    };
  } catch (err) {
    console.error("optimizeImagePrompt failed", err);
    return null;
  }
}
