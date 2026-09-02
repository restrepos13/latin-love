import fs from "fs";
import path from "path";
import crypto from "crypto";
import multer from "multer";
import { NextFunction, Request, Response } from "express";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env, s3Enabled } from "../../config/env";
import { HttpError } from "../../middleware/errorHandler";

export const uploadsDir = path.join(__dirname, "../../../uploads");
fs.mkdirSync(uploadsDir, { recursive: true });

// Antes esto se usaba para firmar la URL UNA vez, al subir la foto, y esa URL
// (con su firma ya vencida a la semana) se guardaba tal cual en Photo.url
// para siempre — toda foto subida a S3 se rompía a los 7 días. Ahora se firma
// fresca en cada lectura (ver toPublicPhotoUrl), así que este TTL solo cubre
// la ventana de una sola respuesta de la API, no cuánto debe "durar" la foto.
const PRESIGNED_URL_TTL_SECONDS = 60 * 60;
// Prefijo que distingue "esto es una key de S3 guardada en Photo.url, hay que
// firmarla de nuevo antes de mandarla" de una URL local (`${BACKEND_URL}/uploads/...`),
// que nunca vence y se sirve tal cual.
const S3_KEY_PREFIX = "s3-key:";
const MAX_PHOTO_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_PHOTO_MIME_TYPES = new Set(["image/jpeg", "image/png"]);

const s3Client = s3Enabled
  ? new S3Client({
      region: env.S3_REGION ?? env.AWS_REGION,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID as string,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY as string,
      },
    })
  : undefined;

export const upload = multer({
  storage: s3Enabled
    ? multer.memoryStorage()
    : multer.diskStorage({
        destination: uploadsDir,
        filename: (_req, file, cb) => {
          cb(null, `${crypto.randomUUID()}${path.extname(file.originalname)}`);
        },
      }),
  limits: { fileSize: MAX_PHOTO_SIZE_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_PHOTO_MIME_TYPES.has(file.mimetype)) {
      return cb(new HttpError(400, "Solo se permiten fotos JPG o PNG"));
    }
    cb(null, true);
  },
});

// Envuelve upload.single para traducir errores de multer (tamaño excedido) al
// mismo formato que el resto de la API — sin esto, un archivo de +10MB caía
// al handler 500 genérico de errorHandler.ts en vez de un 400 claro.
export function uploadPhoto(req: Request, res: Response, next: NextFunction) {
  upload.single("photo")(req, res, (err: unknown) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      return next(new HttpError(400, "La foto no puede pesar más de 10 MB"));
    }
    next(err);
  });
}

// sin credenciales AWS las fotos se guardan en backend/uploads/ y se sirven como estáticos; con credenciales se suben a S3
export async function resolvePhotoUrl(file: Express.Multer.File): Promise<string> {
  if (!s3Enabled || !s3Client) return `${env.BACKEND_URL}/uploads/${file.filename}`;

  const key = `${crypto.randomUUID()}${path.extname(file.originalname)}`;
  await s3Client.send(
    new PutObjectCommand({
      Bucket: env.S3_BUCKET_NAME,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype,
    })
  );

  // Se guarda la key, no una URL firmada — una URL firmada vence, la key no.
  return `${S3_KEY_PREFIX}${key}`;
}

// Todo call site que le muestre una foto al frontend tiene que pasar el
// `.url` guardado por acá antes de mandarlo — para una foto local no hace
// nada (ya es la URL final), para una de S3 firma una URL fresca en el
// momento en vez de servir una que pudo haber vencido hace tiempo.
export async function toPublicPhotoUrl(storedUrl: string): Promise<string> {
  if (!storedUrl.startsWith(S3_KEY_PREFIX)) return storedUrl;
  if (!s3Enabled || !s3Client) return storedUrl;

  const key = storedUrl.slice(S3_KEY_PREFIX.length);
  const getCommand = new GetObjectCommand({ Bucket: env.S3_BUCKET_NAME, Key: key });
  return getSignedUrl(s3Client, getCommand, { expiresIn: PRESIGNED_URL_TTL_SECONDS });
}

// Atajo para el caso más común: un arreglo de fotos (o solo la principal)
// que hay que resolver antes de mandarlo al frontend.
export async function resolvePhotos<T extends { url: string }>(photos: T[]): Promise<T[]> {
  return Promise.all(photos.map(async (photo) => ({ ...photo, url: await toPublicPhotoUrl(photo.url) })));
}

export async function deletePhotoFile(url: string): Promise<void> {
  if (url.startsWith(S3_KEY_PREFIX)) {
    // Antes esta rama no existía: con S3 habilitado, borrar una foto desde
    // la app solo quitaba la fila de Photo — el archivo se quedaba vivo en
    // el bucket para siempre, acumulando costo sin que nada en la app lo
    // reflejara.
    if (!s3Enabled || !s3Client) return;
    const key = url.slice(S3_KEY_PREFIX.length);
    await s3Client.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET_NAME, Key: key }));
    return;
  }
  const filename = path.basename(url);
  const filePath = path.join(uploadsDir, filename);
  fs.rm(filePath, { force: true }, () => undefined);
}
