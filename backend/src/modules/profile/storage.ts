import fs from "fs";
import path from "path";
import crypto from "crypto";
import multer from "multer";
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env, s3Enabled } from "../../config/env";

export const uploadsDir = path.join(__dirname, "../../../uploads");
fs.mkdirSync(uploadsDir, { recursive: true });

const PRESIGNED_URL_TTL_SECONDS = 7 * 24 * 60 * 60;

const s3Client = s3Enabled
  ? new S3Client({
      region: env.AWS_REGION,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID as string,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY as string,
      },
    })
  : undefined;

export const upload = multer(
  s3Enabled
    ? { storage: multer.memoryStorage() }
    : {
        storage: multer.diskStorage({
          destination: uploadsDir,
          filename: (_req, file, cb) => {
            cb(null, `${crypto.randomUUID()}${path.extname(file.originalname)}`);
          },
        }),
      }
);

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
