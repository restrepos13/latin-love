import { RekognitionClient, DetectFacesCommand } from "@aws-sdk/client-rekognition";
import { env, faceDetectionEnabled } from "../config/env";
import { reportError } from "./reportError";

const rekognitionClient = faceDetectionEnabled ? new RekognitionClient({ region: env.AWS_REGION }) : undefined;

// Aviso suave, nunca bloqueo: si Rekognition no encuentra un rostro (o la
// llamada falla por lo que sea — permisos, límite de tasa, región mal
// configurada), la foto se guarda igual. El interruptor de Configuración
// decide si vale la pena ni siquiera llamar a Rekognition; esta función
// nunca decide "rechazar" nada por su cuenta.
export async function looksLikeItHasNoFace(imageBuffer: Buffer): Promise<boolean> {
  if (!faceDetectionEnabled || !rekognitionClient) return false;

  try {
    const result = await rekognitionClient.send(
      new DetectFacesCommand({ Image: { Bytes: imageBuffer } })
    );
    return (result.FaceDetails?.length ?? 0) === 0;
  } catch (err) {
    reportError(err, { source: "faceDetection.looksLikeItHasNoFace" });
    return false;
  }
}
