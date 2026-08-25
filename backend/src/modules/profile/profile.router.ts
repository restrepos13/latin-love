import { Router } from "express";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { HttpError } from "../../middleware/errorHandler";
import { upsertProfileSchema } from "./profile.schemas";
import { deletePhotoFile, resolvePhotoUrl, upload } from "./storage";

const router = Router();

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const profile = await prisma.profile.findUnique({
      where: { userId: req.userId as string },
      include: { interests: true },
    });
    const photos = await prisma.photo.findMany({
      where: { userId: req.userId as string },
      orderBy: { order: "asc" },
    });
    if (!profile) return res.json(null);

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
  "/photos",
  requireAuth,
  upload.single("photo"),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(400, "Missing photo file");
    const userId = req.userId as string;

    const url = await resolvePhotoUrl(req.file);
    const existingCount = await prisma.photo.count({ where: { userId } });

    const photo = await prisma.photo.create({
      data: { userId, url, order: existingCount, isPrimary: existingCount === 0 },
    });

    res.status(201).json(photo);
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

    res.status(204).send();
  })
);

export default router;
