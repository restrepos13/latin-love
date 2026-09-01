import { Router } from "express";
import multer from "multer";
import rateLimit from "express-rate-limit";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { HttpError } from "../../middleware/errorHandler";
import { compareFaces, verifyIdDocumentName } from "../../lib/identityVerification";
import { toPublicPhotoUrl } from "./storage";

const MAX_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png"]);

// Memoria, nunca disco ni S3 a propósito: estas fotos se mandan a la IA en la
// misma petición y se descartan — ver identityVerification.ts. No comparten
// el multer de storage.ts porque ese sí persiste (fotos de perfil normales).
const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new HttpError(400, "Solo se permiten fotos JPG o PNG"));
    }
    cb(null, true);
  },
});

// Cada intento llama a Bedrock (costo real) — este tope evita que alguien
// martille el endpoint probando fotos una y otra vez.
const verificationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req.userId as string) ?? "anonymous",
});

const router = Router();

router.post(
  "/selfie",
  requireAuth,
  verificationLimiter,
  memoryUpload.single("selfie"),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(400, "Falta la foto");
    const userId = req.userId as string;

    // Se compara contra la primera foto de perfil (la principal si hay una
    // marcada) — sin ninguna foto de perfil no hay contra qué comparar.
    const referencePhoto = await prisma.photo.findFirst({
      where: { userId },
      orderBy: [{ isPrimary: "desc" }, { order: "asc" }],
    });
    if (!referencePhoto) {
      throw new HttpError(400, "Agrega al menos una foto a tu perfil antes de verificarte.");
    }

    const referenceUrl = await toPublicPhotoUrl(referencePhoto.url);
    const referenceResponse = await fetch(referenceUrl);
    if (!referenceResponse.ok) throw new HttpError(500, "No pudimos leer tu foto de perfil.");
    const referenceBuffer = Buffer.from(await referenceResponse.arrayBuffer());

    const result = await compareFaces(
      { base64: req.file.buffer.toString("base64"), mediaType: req.file.mimetype },
      {
        base64: referenceBuffer.toString("base64"),
        mediaType: referenceResponse.headers.get("content-type") ?? "image/jpeg",
      }
    );

    if (result.matches) {
      await prisma.user.update({ where: { id: userId }, data: { selfieVerifiedAt: new Date() } });
    }
    res.json(result);
  })
);

router.post(
  "/id-document",
  requireAuth,
  verificationLimiter,
  memoryUpload.single("document"),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(400, "Falta la foto del documento");
    const userId = req.userId as string;

    const profile = await prisma.profile.findUnique({ where: { userId }, select: { name: true } });
    if (!profile) throw new HttpError(400, "Completa tu perfil antes de verificar tu documento.");

    const result = await verifyIdDocumentName(
      { base64: req.file.buffer.toString("base64"), mediaType: req.file.mimetype },
      profile.name
    );

    if (result.matches) {
      await prisma.user.update({ where: { id: userId }, data: { idVerifiedAt: new Date() } });
    }
    res.json(result);
  })
);

export default router;
