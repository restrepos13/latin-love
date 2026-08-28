import { Router } from "express";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";
import { toPublicPhotoUrl } from "../profile/storage";

const router = Router();

// Mismo valor que EVENTS_LIST_CAP en admin.router.ts (ese es privado a ese
// archivo, así que se repite el número acá) -- techo de seguridad, no
// paginación real todavía.
const EVENTS_LIST_CAP = 500;

type OrganizerSummary = { id: string; name: string; photoUrl: string | null };

// Event.createdByUserId es un String plano, sin relación de Prisma a
// propósito (ver comentario en schema.prisma junto a Campaign.createdByUserId)
// -- no se puede resolver el organizador con un include, así que se hace en
// un batch aparte por Profile+Photo. Si el id no tiene Profile (cuenta
// borrada, dato viejo, etc.) el organizador es null en vez de reventar.
async function resolveOrganizersByUserId(userIds: string[]): Promise<Map<string, OrganizerSummary>> {
  if (userIds.length === 0) return new Map();

  const [profiles, primaryPhotos] = await Promise.all([
    prisma.profile.findMany({
      where: { userId: { in: userIds } },
      select: { userId: true, name: true },
    }),
    prisma.photo.findMany({
      where: { userId: { in: userIds }, isPrimary: true },
      select: { userId: true, url: true },
    }),
  ]);

  const rawPhotoUrlByUserId = new Map(primaryPhotos.map((photo) => [photo.userId, photo.url]));

  const entries = await Promise.all(
    profiles.map(async (profile): Promise<[string, OrganizerSummary]> => {
      const rawPhotoUrl = rawPhotoUrlByUserId.get(profile.userId) ?? null;
      return [
        profile.userId,
        {
          id: profile.userId,
          name: profile.name,
          photoUrl: rawPhotoUrl ? await toPublicPhotoUrl(rawPhotoUrl) : null,
        },
      ];
    })
  );

  return new Map(entries);
}

router.get(
  "/",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (_req, res) => {
    const events = await prisma.event.findMany({
      where: { active: true, startsAt: { gte: new Date() } },
      orderBy: { startsAt: "asc" },
      take: EVENTS_LIST_CAP,
      select: {
        id: true,
        title: true,
        description: true,
        location: true,
        startsAt: true,
        imageUrl: true,
        category: true,
        country: true,
        capacity: true,
        createdByUserId: true,
      },
    });

    const organizerByUserId = await resolveOrganizersByUserId([
      ...new Set(events.map((event) => event.createdByUserId)),
    ]);

    res.json(
      events.map(({ createdByUserId, ...event }) => ({
        ...event,
        organizer: organizerByUserId.get(createdByUserId) ?? null,
      }))
    );
  })
);

router.get(
  "/next",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (_req, res) => {
    const event = await prisma.event.findFirst({
      where: { active: true, startsAt: { gte: new Date() } },
      orderBy: { startsAt: "asc" },
    });
    res.json(event ?? null);
  })
);

export default router;
