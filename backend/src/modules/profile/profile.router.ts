import { Router } from "express";
import rateLimit from "express-rate-limit";
import bcrypt from "bcrypt";
import { z } from "zod";
import { REFRESH_COOKIE_NAME } from "../../lib/jwt";
import type { Profile } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";
import { HttpError } from "../../middleware/errorHandler";
import { bedrockEnabled } from "../../config/env";
import { extractInterestsFromBio } from "../../lib/bedrock";
import {
  cupidoAffinityInputSchema,
  extractInterestsSchema,
  privacySettingsSchema,
  translationSettingsSchema,
  travelSettingsSchema,
  upsertProfileSchema,
} from "./profile.schemas";
import { deletePhotoFile, resizeForUpload, resolvePhotoUrl, resolvePhotos, toPublicPhotoUrl, uploadPhoto } from "./storage";
import { looksLikeItHasNoFace } from "../../lib/faceDetection";
import { getBooleanSetting } from "../../lib/settings";

const router = Router();

export type AffinityQuizFields = Pick<Profile, "seekingType" | "idealWeekend" | "partnerValue" | "wantsKids">;

// Heurística simple para mostrar un "% de afinidad" en el carrusel de
// Afinidad de Cupido (GET /discovery/cupido-recommendations) — NO es un score
// de compatibilidad validado científicamente, es solo una cuenta de
// coincidencias visibles escalada a un rango creíble:
// - Base 50 (nadie ve "0% de afinidad" con alguien que ya es candidato elegible).
// - +10 por cada respuesta del quiz de 4 preguntas que coincide entre los dos
//   perfiles (hasta +40).
// - +5 por cada señal compartida que ya calcula createMatcher (intereses,
//   intenciones, idiomas), topado en 5 señales (hasta +25).
// - Tope final en 98 — nunca 100%, para no prometer una precisión que esta
//   heurística no tiene.
export function computeAffinityPercentage(
  myProfile: AffinityQuizFields,
  matchOrCandidateSharedSignals: { candidateQuiz: AffinityQuizFields; sharedSignalsCount: number }
): number {
  const { candidateQuiz, sharedSignalsCount } = matchOrCandidateSharedSignals;
  const quizFields: (keyof AffinityQuizFields)[] = ["seekingType", "idealWeekend", "partnerValue", "wantsKids"];
  const quizMatches = quizFields.filter(
    (field) => myProfile[field] != null && myProfile[field] === candidateQuiz[field]
  ).length;

  const raw = 50 + quizMatches * 10 + Math.min(sharedSignalsCount, 5) * 5;
  return Math.min(raw, 98);
}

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

// Todos estos exigen un perfil ya creado (update, no upsert): se llega a estas
// pantallas desde Funciones Avanzadas, que vive detrás del onboarding, así que
// no hay caso real de configurarlas antes de tener perfil — y un upsert acá
// crearía una fila incompleta sin nombre ni fecha de nacimiento.
async function requireOwnProfile(userId: string): Promise<void> {
  const exists = await prisma.profile.findUnique({ where: { userId }, select: { userId: true } });
  if (!exists) throw new HttpError(400, "Completa tu perfil primero");
}

router.patch(
  "/me/translation",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = translationSettingsSchema.parse(req.body);
    const userId = req.userId as string;
    await requireOwnProfile(userId);

    const profile = await prisma.profile.update({
      where: { userId },
      data,
      select: {
        autoTranslate: true,
        showOriginalAlways: true,
        primaryLanguage: true,
        otherLanguages: true,
      },
    });

    res.json(profile);
  })
);

router.patch(
  "/me/privacy",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { discoverable } = privacySettingsSchema.parse(req.body);
    const userId = req.userId as string;
    await requireOwnProfile(userId);

    const profile = await prisma.profile.update({
      where: { userId },
      data: { discoverable },
      select: { discoverable: true },
    });

    res.json(profile);
  })
);

router.put(
  "/me/travel",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { city, country, lat, lng } = travelSettingsSchema.parse(req.body);
    const userId = req.userId as string;
    await requireOwnProfile(userId);

    const profile = await prisma.profile.update({
      where: { userId },
      data: { travelCity: city, travelCountry: country, travelLat: lat, travelLng: lng },
      select: { travelCity: true, travelCountry: true, travelLat: true, travelLng: true },
    });

    res.json(profile);
  })
);

// Volver a la ubicación real. Los cuatro campos se limpian juntos: dejar
// travelCity sin travelLat mostraría "estás viendo Bogotá" mientras las
// distancias se siguen calculando desde la ubicación real.
router.delete(
  "/me/travel",
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.userId as string;
    await requireOwnProfile(userId);

    await prisma.profile.update({
      where: { userId },
      data: { travelCity: null, travelCountry: null, travelLat: null, travelLng: null },
    });

    res.status(204).send();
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

// Poblado por el quiz "Afinidad de Cupido" del frontend — sobreescribible si
// el usuario lo repite (siempre pisa las 4 respuestas anteriores, no hace
// merge parcial). Requiere que el Profile ya exista (se crea en el
// onboarding obligatorio vía PUT /profile/me) — acá solo se actualizan los 4
// campos nuevos, nunca se crea el Profile desde cero.
router.post(
  "/cupido-affinity",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const data = cupidoAffinityInputSchema.parse(req.body);
    const userId = req.userId as string;

    const existing = await prisma.profile.findUnique({ where: { userId } });
    if (!existing) throw new HttpError(400, "Complete your profile before continuing");

    await prisma.profile.update({ where: { userId }, data });

    res.status(204).send();
  })
);

router.post(
  "/photos",
  requireAuth,
  uploadPhoto,
  asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(400, "Missing photo file");
    const userId = req.userId as string;

    // Aviso, no bloqueo: se revisa sobre la misma versión redimensionada que
    // se va a guardar (no el original, que puede pesar más de lo que
    // Rekognition acepta inline). El interruptor en Configuración existe
    // para cuando esta validación no haga falta — apagado, ni se llama.
    const [url, faceCheckEnabled] = await Promise.all([
      resolvePhotoUrl(req.file),
      getBooleanSetting("photo_face_check_enabled"),
    ]);
    const noFaceDetected = faceCheckEnabled && (await looksLikeItHasNoFace(await resizeForUpload(req.file.buffer)));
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

    res.status(201).json({ ...photo, url: await toPublicPhotoUrl(photo.url), noFaceDetected });
  })
);

// Borrado de cuenta autoservicio (RGPD art. 17 / Habeas Data). Antes el único
// `user.delete` vivía en el panel de staff, así que un usuario no tenía forma de
// irse: tenía que escribir y esperar. Pide la contraseña actual porque un
// borrado es irreversible y una sesión robada no debería poder ejecutarlo.
router.delete(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { password } = z.object({ password: z.string().min(1) }).parse(req.body);
    const userId = req.userId as string;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true },
    });
    if (!user) throw new HttpError(404, "Cuenta no encontrada");

    // Una cuenta creada por Google no tiene contraseña; se rechaza con un
    // mensaje claro en vez de dejar pasar el borrado sin verificar nada.
    if (!user.passwordHash) {
      throw new HttpError(
        400,
        "Tu cuenta se creó con Google. Escríbenos para eliminarla.",
        "NO_PASSWORD_SET"
      );
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) throw new HttpError(401, "Contraseña incorrecta");

    // Las fotos se borran del almacenamiento antes que la fila: después del
    // delete, el cascade se lleva los registros y ya no habría forma de saber
    // qué archivos quedaron huérfanos ocupando espacio.
    const photos = await prisma.photo.findMany({ where: { userId }, select: { url: true } });
    await Promise.all(photos.map((photo) => deletePhotoFile(photo.url)));

    // El resto (perfil, fotos, swipes, matches, mensajes, bloqueos, reportes,
    // notificaciones…) se va por los onDelete: Cascade ya declarados en el schema.
    await prisma.user.delete({ where: { id: userId } });

    res.clearCookie(REFRESH_COOKIE_NAME);
    res.status(204).send();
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
