import { InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import { env } from "../config/env";
import { client, recordAiUsage, extractJsonBlock } from "./bedrock";

/**
 * Verificación de identidad con IA — selfie contra foto de perfil, y nombre
 * del documento contra el nombre de la cuenta.
 *
 * Ninguna de las dos imágenes se guarda en ningún lado: llegan como buffer,
 * se mandan a Bedrock en la misma petición, y se descartan. Solo persiste el
 * resultado (un timestamp en User.selfieVerifiedAt/idVerifiedAt) — ver
 * profile/verification.router.ts, que es el único llamador.
 */

export interface ImageInput {
  base64: string;
  mediaType: string;
}

export interface FaceMatchResult {
  matches: boolean;
  reason: string;
}

const FACE_MATCH_SYSTEM_PROMPT = `Comparas dos fotos de rostros para la verificación de identidad de una app de citas: una selfie que la persona acaba de tomar, y una foto que ya tiene en su perfil.

Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional ni bloques de código:
{"matches": boolean, "reason": string}

- "matches": true solo si es razonablemente la misma persona. No hace falta que la iluminación, el ángulo o la expresión sean idénticos — evalúa rasgos faciales generales (forma de la cara, ojos, nariz, edad aparente).
- "reason": una frase corta en español, pensada para mostrarse directamente a esa persona. Si coincide, algo breve y positivo. Si no coincide (o si alguna de las dos imágenes no muestra un rostro humano claro), explica qué pasó sin sonar acusatorio — puede ser una foto borrosa, mal encuadrada, o simplemente no la misma persona.`;

export async function compareFaces(selfie: ImageInput, reference: ImageInput): Promise<FaceMatchResult> {
  if (!client) {
    return { matches: false, reason: "La verificación no está disponible en este momento. Intenta más tarde." };
  }

  try {
    const command = new InvokeModelCommand({
      modelId: env.BEDROCK_MODEL_ID,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 300,
        system: FACE_MATCH_SYSTEM_PROMPT,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: "Selfie recién tomada:" },
              { type: "image", source: { type: "base64", media_type: selfie.mediaType, data: selfie.base64 } },
              { type: "text", text: "Foto ya existente en el perfil:" },
              { type: "image", source: { type: "base64", media_type: reference.mediaType, data: reference.base64 } },
            ],
          },
        ],
      }),
    });

    const response = await client.send(command);
    const payload = JSON.parse(new TextDecoder().decode(response.body));
    void recordAiUsage("selfie_verification", env.BEDROCK_MODEL_ID as string, payload.usage);

    const parsed = extractJsonBlock(payload.content?.[0]?.text ?? "") as Partial<FaceMatchResult> | null;
    if (!parsed || typeof parsed.matches !== "boolean") {
      return { matches: false, reason: "No pudimos procesar la selfie. Intenta de nuevo." };
    }
    return { matches: parsed.matches, reason: parsed.reason ?? "" };
  } catch (err) {
    console.error("compareFaces failed", err);
    return { matches: false, reason: "No pudimos procesar la selfie. Intenta de nuevo." };
  }
}

export interface IdNameCheckResult {
  matches: boolean;
  extractedName: string | null;
  reason: string;
}

// Quita tildes/mayúsculas/puntuación y ordena las palabras — así "Andrés
// García López" coincide con "García López Andrés" o con acentos distintos,
// sin exigir una coincidencia carácter por carácter que un OCR casi nunca da.
function nameWords(name: string): Set<string> {
  return new Set(
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z\s]/g, "")
      .split(/\s+/)
      .filter(Boolean)
  );
}

// Contencion, no igualdad exacta: la cuenta suele tener solo el nombre de
// pila ("Santiago"), mientras que el documento siempre trae el nombre legal
// completo ("Santiago Restrepo Gomez"). Exigir coincidencia palabra por
// palabra rechazaria a cualquiera que no puso su nombre completo en el
// perfil -- basta con que cada palabra de la cuenta aparezca en el documento.
function accountNameMatchesDocument(accountName: string, extractedName: string): boolean {
  const accountWords = nameWords(accountName);
  const documentWords = nameWords(extractedName);
  if (accountWords.size === 0) return false;
  return [...accountWords].every((word) => documentWords.has(word));
}

const ID_DOCUMENT_SYSTEM_PROMPT = `Lees el nombre completo impreso en un documento de identidad (cédula, pasaporte, licencia de conducir) para verificar la identidad de un usuario de una app de citas.

Extraes ÚNICAMENTE el nombre completo de la persona. NUNCA extraigas, menciones ni repitas el número de documento, la fecha de nacimiento, la dirección, ni ningún otro dato del documento — eso no se recolecta.

Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional ni bloques de código:
{"name": string|null}

"name" es el nombre completo tal como aparece impreso, o null si la imagen no muestra un documento de identidad legible.`;

export async function verifyIdDocumentName(document: ImageInput, accountName: string): Promise<IdNameCheckResult> {
  if (!client) {
    return { matches: false, extractedName: null, reason: "La verificación no está disponible en este momento. Intenta más tarde." };
  }

  try {
    const command = new InvokeModelCommand({
      modelId: env.BEDROCK_MODEL_ID,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 300,
        system: ID_DOCUMENT_SYSTEM_PROMPT,
        messages: [
          {
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: document.mediaType, data: document.base64 } },
            ],
          },
        ],
      }),
    });

    const response = await client.send(command);
    const payload = JSON.parse(new TextDecoder().decode(response.body));
    void recordAiUsage("id_document_verification", env.BEDROCK_MODEL_ID as string, payload.usage);

    const parsed = extractJsonBlock(payload.content?.[0]?.text ?? "") as { name?: string | null } | null;
    const extractedName = typeof parsed?.name === "string" && parsed.name.trim() ? parsed.name.trim() : null;
    if (!extractedName) {
      return { matches: false, extractedName: null, reason: "No pudimos leer un documento de identidad válido en esa imagen." };
    }

    const matches = accountNameMatchesDocument(accountName, extractedName);
    return {
      matches,
      extractedName,
      reason: matches
        ? "El nombre coincide con tu cuenta."
        : `Leímos "${extractedName}" en el documento, que no coincide con el nombre de tu cuenta. Verifica que sea el mismo nombre.`,
    };
  } catch (err) {
    console.error("verifyIdDocumentName failed", err);
    return { matches: false, extractedName: null, reason: "No pudimos procesar el documento. Intenta de nuevo." };
  }
}
