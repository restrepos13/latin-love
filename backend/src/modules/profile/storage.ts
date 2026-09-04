import fs from "fs";
import path from "path";
import crypto from "crypto";
import multer from "multer";
import sharp from "sharp";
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
// fresca (con cache, ver presignedUrlCache abajo) en cada lectura, así que
// este TTL es "cuánto dura una URL firmada antes de cambiar", no cuánto debe
// "durar" la foto en sí — subido de 1h a 24h para que el navegador tenga una
// ventana real donde la URL de una misma foto no cambia entre visitas y
// pueda servirla de su caché en vez de volver a descargarla siempre.
const PRESIGNED_URL_TTL_SECONDS = 24 * 60 * 60;
// Prefijo que distingue "esto es una key de S3 guardada en Photo.url, hay que
// firmarla de nuevo antes de mandarla" de una URL local (`${BACKEND_URL}/uploads/...`),
// que nunca vence y se sirve tal cual.
const S3_KEY_PREFIX = "s3-key:";
const MAX_PHOTO_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_PHOTO_MIME_TYPES = new Set(["image/jpeg", "image/png"]);
// Un original de celular sin tocar (varios MB, miles de px) se servía tal
// cual a un círculo de 56px igual que a la vista de perfil completa — esto
// topa el lado más largo y siempre reencodifica a JPEG con calidad razonable,
// sin importar el formato de entrada. 1600px alcanza de sobra para la vista
// de detalle más grande que existe hoy.
const MAX_PHOTO_DIMENSION_PX = 1600;
const PHOTO_JPEG_QUALITY = 82;
// Un año — las fotos nunca se sobreescriben en el mismo nombre/key (cada
// subida genera un uuid nuevo), así que una vez servida, esa URL nunca
// cambia de contenido: cachearla "para siempre" del lado del navegador es
// seguro, no solo optimista.
const PHOTO_CACHE_CONTROL = "public, max-age=31536000, immutable";

const s3Client = s3Enabled
  ? new S3Client({
      region: env.S3_REGION ?? env.AWS_REGION,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID as string,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY as string,
      },
    })
  : undefined;

// Memoria en los dos casos (local y S3) a propósito, ahora: el archivo tiene
// que pasar por resizeForUpload antes de tocar disco o S3, así que no hay
// nada que ganar escribiéndolo a disco crudo primero como hacía diskStorage.
export const upload = multer({
  storage: multer.memoryStorage(),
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

// Reencodifica siempre a JPEG (auto-orienta con la EXIF antes de tirar el
// resto de los metadatos) y topa el lado más largo — ver el comentario de
// MAX_PHOTO_DIMENSION_PX arriba. HttpError acá en vez de dejar que sharp
// tire su propio error crudo: un archivo que dice ser JPEG/PNG por MIME type
// pero viene corrupto o truncado terminaba en el 500 genérico en vez de un
// mensaje claro de "sube otra foto".
export async function resizeForUpload(buffer: Buffer): Promise<Buffer> {
  try {
    return await sharp(buffer)
      .rotate()
      .resize({ width: MAX_PHOTO_DIMENSION_PX, height: MAX_PHOTO_DIMENSION_PX, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: PHOTO_JPEG_QUALITY })
      .toBuffer();
  } catch {
    throw new HttpError(400, "No se pudo procesar esta imagen, intenta con otra.");
  }
}

// sin credenciales AWS las fotos se guardan en backend/uploads/ y se sirven como estáticos; con credenciales se suben a S3
export async function resolvePhotoUrl(file: Express.Multer.File): Promise<string> {
  const resized = await resizeForUpload(file.buffer);

  if (!s3Enabled || !s3Client) {
    // Siempre .jpg ahora (todo pasa por resizeForUpload) — express.static
    // decide el Content-Type por la extensión del archivo, así que tiene que
    // coincidir con lo que de verdad se escribió, sin importar cómo se
    // llamaba el original.
    const filename = `${crypto.randomUUID()}.jpg`;
    await fs.promises.writeFile(path.join(uploadsDir, filename), resized);
    return `${env.BACKEND_URL}/uploads/${filename}`;
  }

  const key = `${crypto.randomUUID()}.jpg`;
  await s3Client.send(
    new PutObjectCommand({
      Bucket: env.S3_BUCKET_NAME,
      Key: key,
      Body: resized,
      ContentType: "image/jpeg",
      CacheControl: PHOTO_CACHE_CONTROL,
    })
  );

  // Se guarda la key, no una URL firmada — una URL firmada vence, la key no.
  return `${S3_KEY_PREFIX}${key}`;
}

// Antes se firmaba una URL nueva en CADA lectura — como la firma cambia la
// query string entera, la misma foto salía con una URL distinta en cada
// respuesta de la API, y el navegador nunca podía servirla de su caché ni
// aunque acabara de descargarla hace un segundo. Este cache en memoria (vive
// mientras viva el proceso, sin límite de entradas — a este volumen de fotos
// no vale la pena una LRU todavía) devuelve la misma URL para la misma key
// mientras siga vigente, con margen para no servir por error una que expire
// a mitad de una descarga en curso.
const presignedUrlCache = new Map<string, { url: string; expiresAt: number }>();
const PRESIGNED_URL_SAFETY_MARGIN_MS = 5 * 60 * 1000;

// Todo call site que le muestre una foto al frontend tiene que pasar el
// `.url` guardado por acá antes de mandarlo — para una foto local no hace
// nada (ya es la URL final), para una de S3 firma una URL fresca en el
// momento en vez de servir una que pudo haber vencido hace tiempo.
export async function toPublicPhotoUrl(storedUrl: string): Promise<string> {
  if (!storedUrl.startsWith(S3_KEY_PREFIX)) return storedUrl;
  if (!s3Enabled || !s3Client) return storedUrl;

  const key = storedUrl.slice(S3_KEY_PREFIX.length);
  const cached = presignedUrlCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.url;

  const getCommand = new GetObjectCommand({ Bucket: env.S3_BUCKET_NAME, Key: key });
  const url = await getSignedUrl(s3Client, getCommand, { expiresIn: PRESIGNED_URL_TTL_SECONDS });
  presignedUrlCache.set(key, {
    url,
    expiresAt: Date.now() + PRESIGNED_URL_TTL_SECONDS * 1000 - PRESIGNED_URL_SAFETY_MARGIN_MS,
  });
  return url;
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
    presignedUrlCache.delete(key);
    return;
  }
  const filename = path.basename(url);
  const filePath = path.join(uploadsDir, filename);
  fs.rm(filePath, { force: true }, () => undefined);
}
