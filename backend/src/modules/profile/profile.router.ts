import { Router } from "express";
import rateLimit from "express-rate-limit";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { HttpError } from "../../middleware/errorHandler";
import { bedrockEnabled } from "../../config/env";
import { extractInterestsFromBio } from "../../lib/bedrock";
import { extractInterestsSchema, upsertProfileSchema } from "./profile.schemas";
import { deletePhotoFile, resolvePhotoUrl, resolvePhotos, toPublicPhotoUrl, uploadPhoto } from "./storage";

const router = Router();

// El único endpoint que llama a Bedrock accesible por cualquier USER (los demás
// son solo para DEV) — sin límite propio, cualquier cuenta real podría generar
// gasto real en un ciclo, acotado solo por el limiter genérico de toda la app.
const extractInterestsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req.userId as string) ?? "anonymous",
});

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const profile = await prisma.profile.findUnique({
      where: { userId: req.userId as string },
      include: { interests: true },
    });
    const rawPhotos = await prisma.photo.findMany({
      where: { userId: req.userId as string },
      orderBy: { order: "asc" },
    });
    if (!profile) return res.json(null);

    const photos = await resolvePhotos(rawPhotos);

    const { interests, ...profileFields } = profile;
    return res.json({
      ...profileFields,
      interestIds: interests.map((interest) => interest.id),
      photos,
    });
  })
);

router.put(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { interestIds, ...data } = upsertProfileSchema.parse(req.body);
    const userId = req.userId as string;

    const profile = await prisma.profile.upsert({
      where: { userId },
      create: { userId, ...data, interests: { connect: interestIds.map((id) => ({ id })) } },
      update: { ...data, interests: { set: interestIds.map((id) => ({ id })) } },
      include: { interests: true },
    });

    const { interests, ...profileFields } = profile;
    res.json({ ...profileFields, interestIds: interests.map((interest) => interest.id) });
  })
);

router.post(
  "/extract-interests",
  requireAuth,
  extractInterestsLimiter,
  asyncHandler(async (req, res) => {
    const { bio } = extractInterestsSchema.parse(req.body);

    if (!bedrockEnabled) {
      return res.json({ interestIds: [], customTags: [] });
    }

    const catalog = await prisma.interest.findMany({ select: { id: true, label: true } });

    try {
      const { matchedLabels, suggestedTags } = await extractInterestsFromBio(
        bio,
        catalog.map((interest) => interest.label)
      );
      const labelToId = new Map(catalog.map((interest) => [interest.label, interest.id]));
      const interestIds = matchedLabels
        .map((label) => labelToId.get(label))
        .filter((id): id is string => Boolean(id));

      return res.json({ interestIds, customTags: suggestedTags });
    } catch (err) {
      console.error("extractInterestsFromBio failed", err);
      return res.json({ interestIds: [], customTags: [] });
    }
  })
);

router.post(
  "/photos",
  requireAuth,
  uploadPhoto,
  asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(400, "Missing photo file");
    const userId = req.userId as string;

    const url = await resolvePhotoUrl(req.file);
    const existingCount = await prisma.photo.count({ where: { userId } });

    const photo = await prisma.photo.create({
      data: { userId, url, order: existingCount, isPrimary: existingCount === 0 },
    });

    // Dos subidas concurrentes (normal en un selector múltiple) pueden leer
    // existingCount=0 ambas y crear dos fotos marcadas isPrimary — esto no cierra
    // esa ventana, pero la hace auto-corregible: quien sea que llegue acá de
    // último dentro de esa ventana deja exactamente una foto marcada como
    // principal en vez de que el estado inconsistente se quede pegado para siempre.
    if (photo.isPrimary) {
      await prisma.photo.updateMany({
        where: { userId, isPrimary: true, id: { not: photo.id } },
        data: { isPrimary: false },
      });
    }

    res.status(201).json({ ...photo, url: await toPublicPhotoUrl(photo.url) });
  })
);

router.delete(
  "/photos/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.userId as string;
    const photo = await prisma.photo.findUnique({ where: { id: req.params.id } });
    if (!photo || photo.userId !== userId) throw new HttpError(404, "Photo not found");

    await prisma.photo.delete({ where: { id: photo.id } });
    await deletePhotoFile(photo.url);

    // Si la que se borró era la principal, se promueve otra en su lugar — antes
    // de esto, borrar la principal podía dejar al usuario sin ninguna foto
    // marcada como principal (se seguía viendo bien de casualidad porque los
    // sitios que la usan hacen `take: 1` sin isPrimary, pero nada garantizaba eso).
    if (photo.isPrimary) {
      const nextPrimary = await prisma.photo.findFirst({
        where: { userId },
        orderBy: { order: "asc" },
      });
      if (nextPrimary) {
        await prisma.photo.update({ where: { id: nextPrimary.id }, data: { isPrimary: true } });
      }
    }

    res.status(204).send();
  })
);

export default router;
