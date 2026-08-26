import fs from "fs";
import path from "path";
import crypto from "crypto";
import multer from "multer";
import { NextFunction, Request, Response } from "express";
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env, s3Enabled } from "../../config/env";
import { HttpError } from "../../middleware/errorHandler";

export const uploadsDir = path.join(__dirname, "../../../uploads");
fs.mkdirSync(uploadsDir, { recursive: true });

const PRESIGNED_URL_TTL_SECONDS = 7 * 24 * 60 * 60;
const MAX_PHOTO_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_PHOTO_MIME_TYPES = new Set(["image/jpeg", "image/png"]);

const s3Client = s3Enabled
  ? new S3Client({
      region: env.AWS_REGION,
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

  const getCommand = new GetObjectCommand({ Bucket: env.S3_BUCKET_NAME, Key: key });
  return getSignedUrl(s3Client, getCommand, { expiresIn: PRESIGNED_URL_TTL_SECONDS });
}

export async function deletePhotoFile(url: string): Promise<void> {
  if (s3Enabled) return;
  const filename = path.basename(url);
  const filePath = path.join(uploadsDir, filename);
  fs.rm(filePath, { force: true }, () => undefined);
}
