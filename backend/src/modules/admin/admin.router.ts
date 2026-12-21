import crypto from "crypto";
import bcrypt from "bcrypt";
import { Router } from "express";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import qrcode from "qrcode";
import type { User, Profile, NpcProfile, Interest, Prisma, Role } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";
import { HttpError } from "../../middleware/errorHandler";
import { bedrockEnabled, imageGenEnabled, env, twoFactorConfigured } from "../../config/env";
import { authenticator } from "../../lib/totp";
import { encryptTwoFactorSecret, decryptTwoFactorSecret } from "../../lib/twoFactorSecret";
import {
  staffInviteRequestSchema,
  staffRoleChangeSchema,
  twoFactorConfirmSchema,
  twoFactorReauthSchema,
} from "./staff.schemas";
import {
  sendStaffInviteEmail,
  sendStaffRoleChangedEmail,
  sendAccountDeletedEmail,
  sendAccountClaimAcceptedEmail,
  sendAccountClaimRejectedEmail,
} from "../../lib/mailer";
import { suggestAccountClaimReply } from "../../lib/bedrock";
import { wouldRemoveLastDev } from "../../lib/staffGuard";
import { suggestNpcTraits, suggestDecorativeBotProfile, auditChatReply, diagnoseError, type AuditChatTurn } from "../../lib/bedrock";
import {
  generateImage,
  optimizeImagePrompt,
  looksStructured,
  IMAGE_ASPECT_RATIOS,
} from "../../lib/imageGeneration";
import { gatherSystemAuditContext } from "../../lib/auditContext";
import {
  npcProfileSchema,
  npcSuggestRequestSchema,
  decorativeBotSuggestRequestSchema,
  conversationStyleSchema,
  categoryDetailItemSchema,
  knowledgeTopicSchema,
  lifestyleSchema,
  appearanceSchema,
  socialCircleEntrySchema,
  definingEventSchema,
} from "./npc.schemas";
import { eventInputSchema } from "../events/events.schemas";
import { uploadPhoto, resolvePhotoUrl, toPublicPhotoUrl, deletePhotoFile } from "../profile/storage";
import { getAllSettings, writeSetting, getStringSetting, getBooleanSetting } from "../../lib/settings";
import { SETTINGS, SETTINGS_BY_KEY, normalizeSettingValue } from "../../lib/settingsCatalog";
import { buildHandoffContract, deliverHandoffContract } from "../../lib/npcHandoff";
import { recordAuditLog, AUDIT_ACTIONS } from "../../lib/auditLog";
import { getAnalyticsOverview, getCountryDetail, getFunnelStageUsers } from "../../lib/analytics";
import { getAiUsageOverview } from "../../lib/aiUsageReport";
import { setLegalContent } from "../../lib/legalContent";
import { isValidCountryName } from "../../lib/countries";
import { getUserActivityTimeline } from "../../lib/userActivity";

const router = Router();

// Gate global (todas las rutas de este router son de staff, ver el conteo de
// requireAuth por ruta más abajo) para el interruptor "Exigir 2FA a todo el
// staff" (settingsCatalog.ts, apagado por defecto). Corre ADEMÁS del
// requireAuth/requireRole propio de cada ruta, no en su lugar — este solo
// añade "y si el interruptor está prendido, ¿ya activó 2FA?". Deja pasar
// /2fa/* sin esto, o nadie podría llegar a activarlo la primera vez.
router.use(
  requireAuth,
  asyncHandler(async (req, res, next) => {
    if (req.path.startsWith("/2fa/")) return next();
    if (req.userRole !== "ADMIN" && req.userRole !== "DEV") return next();
    if (!(await getBooleanSetting("staff_2fa_required"))) return next();

    const user = await prisma.user.findUnique({
      where: { id: req.userId as string },
      select: { twoFactorEnabledAt: true },
    });
    if (user && !user.twoFactorEnabledAt) {
      throw new HttpError(403, "2FA setup required", "TWO_FACTOR_SETUP_REQUIRED");
    }
    return next();
  })
);

// Ambos endpoints de acá llaman a Bedrock (dinero real por llamada) y antes no
// tenían ningún límite propio más allá del genérico de toda la app — ser DEV-only
// reduce el riesgo pero no lo elimina (un script con un loop por error cuesta
// igual). Mismo patrón que reportLimiter/extractInterestsLimiter: por usuario, no
// por IP.
const bedrockAdminLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req.userId as string) ?? "anonymous",
});

type NpcUserFull = User & {
  profile: (Profile & { interests: Interest[] }) | null;
  npcProfile: NpcProfile | null;
};

// Prisma no da ninguna garantía de forma sobre columnas Json — se re-valida al
// leer, no solo al escribir, para que un valor corrupto o de un schema viejo
// nunca llegue crudo al frontend.
function parseJsonField<T>(schema: z.ZodType<T>, value: Prisma.JsonValue | null | undefined): T {
  const result = schema.safeParse(value ?? undefined);
  return result.success ? result.data : schema.parse(undefined);
}

// Combining diacritical marks (U+0300–U+036F), built from code points so the
// source file has no raw combining characters sitting in it.
const COMBINING_MARKS = new RegExp(
  `[${String.fromCharCode(0x0300)}-${String.fromCharCode(0x036f)}]`,
  "g"
);

function stripDiacritics(value: string): string {
  return value.normalize("NFD").replace(COMBINING_MARKS, "");
}

function generateNpcEmail(name: string): string {
  const slug =
    stripDiacritics(name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "npc";
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${slug}-${suffix}@latinlove.internal`;
}

function toNpcDetail(npcUser: NpcUserFull) {
  return {
    id: npcUser.id,
    email: npcUser.email,
    createdAt: npcUser.createdAt,
    name: npcUser.profile?.name ?? "",
    birthdate: npcUser.profile?.birthdate ?? null,
    gender: npcUser.profile?.gender ?? "FEMALE",
    bio: npcUser.profile?.bio ?? "",
    country: npcUser.profile?.country ?? "",
    city: npcUser.profile?.city ?? "",
    interestIds: npcUser.profile?.interests.map((interest) => interest.id) ?? [],
    customTags: npcUser.profile?.customTags ?? [],
    intentions: npcUser.profile?.intentions ?? [],
    primaryLanguage: npcUser.profile?.primaryLanguage ?? "",
    otherLanguages: npcUser.profile?.otherLanguages ?? [],
    archetype: npcUser.npcProfile?.archetype ?? "",
    personality: npcUser.npcProfile?.personality ?? "",
    backstory: npcUser.npcProfile?.backstory ?? "",
    motivation: npcUser.npcProfile?.motivation ?? "",
    secrets: npcUser.npcProfile?.secrets ?? "",

    conversationStyle: parseJsonField(conversationStyleSchema, npcUser.npcProfile?.conversationStyle),
    likes: parseJsonField(z.array(categoryDetailItemSchema).default([]), npcUser.npcProfile?.likes),
    dislikes: parseJsonField(z.array(categoryDetailItemSchema).default([]), npcUser.npcProfile?.dislikes),
    knowledgeTopics: parseJsonField(
      z.array(knowledgeTopicSchema).default([]),
      npcUser.npcProfile?.knowledgeTopics
    ),
    lifeGoals: npcUser.npcProfile?.lifeGoals ?? [],
    fears: npcUser.npcProfile?.fears ?? [],
    insecurities: npcUser.npcProfile?.insecurities ?? [],
    appGoals: npcUser.npcProfile?.appGoals ?? [],
    boundaryTopics: npcUser.npcProfile?.boundaryTopics ?? [],
    discomfortTriggers: npcUser.npcProfile?.discomfortTriggers ?? [],
    lifestyle: parseJsonField(lifestyleSchema, npcUser.npcProfile?.lifestyle),
    mutableTraits: npcUser.npcProfile?.mutableTraits ?? [],
    immutableTraits: npcUser.npcProfile?.immutableTraits ?? [],
    appearance: parseJsonField(appearanceSchema, npcUser.npcProfile?.appearance),
    socialCircle: parseJsonField(z.array(socialCircleEntrySchema).default([]), npcUser.npcProfile?.socialCircle),
    definingEvents: parseJsonField(
      z.array(definingEventSchema).default([]),
      npcUser.npcProfile?.definingEvents
    ),

    systemPrompt: npcUser.npcProfile?.systemPrompt ?? "",
    replyDelayMinMs: npcUser.npcProfile?.replyDelayMinMs ?? 2000,
    replyDelayMaxMs: npcUser.npcProfile?.replyDelayMaxMs ?? 6000,
    active: npcUser.npcProfile?.active ?? true,
    matchBehavior: npcUser.npcProfile?.matchBehavior ?? "DECORATIVE_REJECT",
    contactPhone: npcUser.npcProfile?.contactPhone ?? "",
    phoneTrustThreshold: npcUser.npcProfile?.phoneTrustThreshold ?? 50,
    saraCharacterCode: npcUser.npcProfile?.saraCharacterCode ?? "",
    updatedAt: npcUser.npcProfile?.updatedAt ?? null,
  };
}

const REPORTS_PAGE_SIZE = 30;

const reportsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
});

router.get(
  "/reports",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const { page } = reportsQuerySchema.parse(req.query);
    const start = (page - 1) * REPORTS_PAGE_SIZE;

    const [items, total] = await Promise.all([
      prisma.report.findMany({
        orderBy: { createdAt: "desc" },
        skip: start,
        take: REPORTS_PAGE_SIZE,
        include: {
          reporter: { select: { id: true, email: true } },
          targetUser: { select: { id: true, email: true, suspendedAt: true } },
        },
      }),
      prisma.report.count(),
    ]);

    res.json({ items, total, page, pageSize: REPORTS_PAGE_SIZE, hasMore: start + REPORTS_PAGE_SIZE < total });
  })
);

// ---------------------------------------------------------------------------
// Log de auditoría — quién hizo qué acción sensible y cuándo (ver
// recordAuditLog en lib/auditLog.ts, llamado desde cada ruta mutante de este
// archivo y de campaigns.router.ts). Solo DEV: el contenido incluye emails de
// staff y detalle de acciones de moderación reales.
// ---------------------------------------------------------------------------

const AUDIT_LOG_PAGE_SIZE = 50;

const auditLogQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  action: z.string().trim().min(1).optional(),
  actorEmail: z.string().trim().min(1).optional(),
  targetType: z.string().trim().min(1).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

router.get(
  "/audit-log",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const { page, action, actorEmail, targetType, from, to } = auditLogQuerySchema.parse(req.query);
    const start = (page - 1) * AUDIT_LOG_PAGE_SIZE;

    const where: Prisma.AdminAuditLogWhereInput = {
      ...(action ? { action } : {}),
      ...(actorEmail ? { actorEmail: { contains: actorEmail, mode: "insensitive" } } : {}),
      ...(targetType ? { targetType } : {}),
      ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
    };

    const [items, total, distinctActions] = await Promise.all([
      prisma.adminAuditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: start,
        take: AUDIT_LOG_PAGE_SIZE,
      }),
      prisma.adminAuditLog.count({ where }),
      // Para poblar el filtro de "acción" en el panel sin hardcodear la lista
      // ahí — si se agrega una AUDIT_ACTIONS nueva, aparece sola apenas se usa.
      prisma.adminAuditLog.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } }),
    ]);

    res.json({
      items,
      total,
      page,
      pageSize: AUDIT_LOG_PAGE_SIZE,
      hasMore: start + AUDIT_LOG_PAGE_SIZE < total,
      availableActions: distinctActions.map((row) => row.action),
    });
  })
);

// ---------------------------------------------------------------------------
// Dashboard de comportamiento — métricas agregadas de personas reales
// (nunca de bots): registros, onboarding, swipes, matches, mensajes,
// usuarios activos y retención por cohorte. Ver lib/analytics.ts.
// ---------------------------------------------------------------------------

const analyticsQuerySchema = z.object({
  days: z.coerce.number().int().min(7).max(90).default(30),
});

router.get(
  "/analytics/overview",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const { days } = analyticsQuerySchema.parse(req.query);
    res.json(await getAnalyticsOverview(days));
  })
);

const countryDetailQuerySchema = z.object({
  name: z.string().trim().refine(isValidCountryName, { message: "País no reconocido" }),
});

router.get(
  "/analytics/country",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const { name } = countryDetailQuerySchema.parse(req.query);
    res.json(await getCountryDetail(name));
  })
);

const funnelStageQuerySchema = z.object({
  stage: z.enum(["neverStarted", "startedIncomplete", "completedNoActivity", "reachedDiscover"]),
  days: z.coerce.number().int().min(7).max(90).default(30),
});

router.get(
  "/analytics/funnel-users",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const { stage, days } = funnelStageQuerySchema.parse(req.query);
    const windowStart = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    res.json(await getFunnelStageUsers(stage, windowStart));
  })
);

router.post(
  "/reports/:id/resolve",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const existing = await prisma.report.findUnique({
      where: { id: req.params.id },
      include: { targetUser: { select: { email: true } } },
    });
    if (!existing) throw new HttpError(404, "Report not found");

    const report = await prisma.report.update({
      where: { id: existing.id },
      data: { status: "REVIEWED" },
    });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.REPORT_RESOLVE,
      targetType: "Report",
      targetId: existing.id,
      targetLabel: `reporte sobre ${existing.targetUser.email}`,
      metadata: { before: existing.status, after: "REVIEWED", reason: existing.reason },
    });
    res.json(report);
  })
);

// Solo DEV puede suspender/reactivar una cuenta de staff (ADMIN o DEV) — un
// ADMIN comprometido o malicioso no debe poder dejar sin acceso a otro admin
// o al equipo de dev. Suspender cuentas normales de USER sigue abierto a
// cualquier ADMIN/DEV, que es el caso de uso real de moderación.
router.post(
  "/users/:id/suspend",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const target = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { id: true, email: true, role: true },
    });
    if (!target) throw new HttpError(404, "User not found");
    if (target.id === req.userId) throw new HttpError(400, "No puedes suspender tu propia cuenta");
    if ((target.role === "ADMIN" || target.role === "DEV") && req.userRole !== "DEV") {
      throw new HttpError(403, "No puedes realizar esta acción sobre esta cuenta");
    }

    const user = await prisma.user.update({
      where: { id: target.id },
      data: { suspendedAt: new Date() },
    });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.USER_SUSPEND,
      targetType: "User",
      targetId: target.id,
      targetLabel: target.email,
    });
    res.json({ id: user.id, email: user.email, suspendedAt: user.suspendedAt });
  })
);

router.post(
  "/users/:id/unsuspend",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const existing = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { id: true, email: true },
    });
    if (!existing) throw new HttpError(404, "User not found");

    const user = await prisma.user.update({
      where: { id: existing.id },
      data: { suspendedAt: null },
    });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.USER_UNSUSPEND,
      targetType: "User",
      targetId: existing.id,
      targetLabel: existing.email,
    });
    res.json({ id: user.id, email: user.email, suspendedAt: user.suspendedAt });
  })
);

// Borrado "entre comillas": no toca ninguna fila de datos todavía, solo
// marca pendingDeletionAt y tumba la sesión activa (mismo criterio que
// force-logout). El borrado real de sus datos lo hace
// accountDeletionScheduler.ts a los 30 días, o antes si rechazan una
// reclamación — ver las rutas de account-claims más abajo.
router.post(
  "/users/:id/delete-account",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const target = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { id: true, email: true, role: true, pendingDeletionAt: true },
    });
    if (!target) throw new HttpError(404, "User not found");
    if (target.role !== "USER") throw new HttpError(400, "Solo se pueden eliminar cuentas de usuario");
    if (target.pendingDeletionAt) throw new HttpError(400, "Esta cuenta ya está en proceso de borrado");

    const user = await prisma.user.update({
      where: { id: target.id },
      data: { pendingDeletionAt: new Date(), tokenVersion: { increment: 1 } },
    });
    await sendAccountDeletedEmail(target.email, `${env.FRONTEND_URL}/reclamar-cuenta`).catch((err) => {
      console.error("sendAccountDeletedEmail failed", err);
    });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.USER_DELETE,
      targetType: "User",
      targetId: target.id,
      targetLabel: target.email,
    });
    res.json({ id: user.id, email: user.email, pendingDeletionAt: user.pendingDeletionAt });
  })
);

// ---------------------------------------------------------------------------
// Reclamaciones de cuenta — ver POST público /account-claims
// (accountClaims.router.ts, sin login) y accountDeletionScheduler.ts (borrado
// definitivo a los 30 días si nunca llega una reclamación).
// ---------------------------------------------------------------------------

const claimStatusQuerySchema = z.object({
  status: z.enum(["PENDING", "ACCEPTED", "REJECTED"]).optional(),
});

router.get(
  "/account-claims",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const { status } = claimStatusQuerySchema.parse(req.query);
    const claims = await prisma.accountClaim.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    res.json(claims);
  })
);

router.post(
  "/account-claims/:id/suggest-reply",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    if (!bedrockEnabled) {
      throw new HttpError(503, "El asistente de IA no está configurado en este entorno.", "BEDROCK_DISABLED");
    }
    const claim = await prisma.accountClaim.findUnique({ where: { id: req.params.id }, select: { message: true } });
    if (!claim) throw new HttpError(404, "Claim not found");

    const suggestion = await suggestAccountClaimReply(claim.message);
    if (!suggestion) throw new HttpError(502, "No se pudo generar una sugerencia, intenta de nuevo.", "BEDROCK_CALL_FAILED");
    res.json({ suggestion });
  })
);

router.post(
  "/account-claims/:id/accept",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const claim = await prisma.accountClaim.findUnique({ where: { id: req.params.id } });
    if (!claim) throw new HttpError(404, "Claim not found");
    if (claim.status !== "PENDING") throw new HttpError(400, "Esta reclamación ya fue resuelta");
    if (!claim.userId) throw new HttpError(400, "Esta reclamación no está ligada a ninguna cuenta — no hay qué restaurar");

    const user = await prisma.user.findUnique({ where: { id: claim.userId }, select: { id: true, email: true, pendingDeletionAt: true } });
    if (!user || !user.pendingDeletionAt) {
      throw new HttpError(400, "Esa cuenta ya no está pendiente de borrado (¿se venció el plazo o ya se resolvió?)");
    }

    await prisma.user.update({ where: { id: user.id }, data: { pendingDeletionAt: null } });
    await prisma.accountClaim.update({
      where: { id: claim.id },
      data: { status: "ACCEPTED", reviewedByUserId: req.userId as string, reviewedAt: new Date() },
    });
    await sendAccountClaimAcceptedEmail(user.email).catch((err) => {
      console.error("sendAccountClaimAcceptedEmail failed", err);
    });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.ACCOUNT_CLAIM_ACCEPT,
      targetType: "AccountClaim",
      targetId: claim.id,
      targetLabel: claim.email,
    });
    res.status(204).send();
  })
);

const rejectClaimSchema = z.object({
  reason: z.string().trim().min(1).max(1000),
});

router.post(
  "/account-claims/:id/reject",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const { reason } = rejectClaimSchema.parse(req.body);
    const claim = await prisma.accountClaim.findUnique({ where: { id: req.params.id } });
    if (!claim) throw new HttpError(404, "Claim not found");
    if (claim.status !== "PENDING") throw new HttpError(400, "Esta reclamación ya fue resuelta");

    // Rechazar es lo que de verdad dispara el borrado definitivo — no hace
    // falta esperar a que se cumplan los 30 días si ya se decidió que no hay
    // vuelta atrás (accountDeletionScheduler.ts nunca la habría tocado
    // mientras la reclamación siguiera PENDING).
    if (claim.userId) {
      const user = await prisma.user.findUnique({ where: { id: claim.userId }, select: { id: true, email: true, photos: { select: { url: true } } } });
      if (user) {
        await Promise.all(user.photos.map((photo) => deletePhotoFile(photo.url)));
        await sendAccountClaimRejectedEmail(user.email, reason).catch((err) => {
          console.error("sendAccountClaimRejectedEmail failed", err);
        });
        await prisma.user.delete({ where: { id: user.id } });
      }
    }

    await prisma.accountClaim.update({
      where: { id: claim.id },
      data: { status: "REJECTED", rejectionReason: reason, reviewedByUserId: req.userId as string, reviewedAt: new Date() },
    });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.ACCOUNT_CLAIM_REJECT,
      targetType: "AccountClaim",
      targetId: claim.id,
      targetLabel: claim.email,
      metadata: { reason },
    });
    res.status(204).send();
  })
);

// ---------------------------------------------------------------------------
// Configuración en caliente. Cambiar un modelo de IA, un tope de gasto o un
// interruptor deja de exigir SSH + editar .env + reiniciar el proceso.
// ---------------------------------------------------------------------------

router.get(
  "/settings",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (_req, res) => {
    const values = await getAllSettings();
    // Se devuelve el catálogo junto a los valores para que el panel sepa qué
    // control dibujar y qué explicación mostrar sin duplicar esa tabla en el
    // frontend, donde se desincronizaría a la primera.
    res.json({ definitions: SETTINGS, values });
  })
);

router.put(
  "/settings",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const { updates } = z
      .object({ updates: z.record(z.string(), z.unknown()) })
      .parse(req.body);

    const actor = await prisma.user.findUnique({
      where: { id: req.userId as string },
      select: { email: true },
    });

    // Se valida TODO antes de escribir nada: guardar la mitad de un cambio
    // dejaría el sistema en un estado que nadie pidió.
    const normalized: { key: string; value: string }[] = [];
    for (const [key, raw] of Object.entries(updates)) {
      const definition = SETTINGS_BY_KEY.get(key);
      if (!definition) throw new HttpError(400, `Ajuste desconocido: ${key}`);

      const value = normalizeSettingValue(definition, raw);
      if (value === null) throw new HttpError(400, `Valor inválido para "${definition.label}"`);
      normalized.push({ key, value });
    }

    const previousValuesByKey = new Map((await getAllSettings()).map((row) => [row.key, row.value]));

    for (const { key, value } of normalized) {
      await writeSetting(key, value, actor?.email ?? null);
      void recordAuditLog({
        actorId: req.userId as string,
        actorRole: req.userRole as Role,
        actorEmail: actor?.email,
        action: AUDIT_ACTIONS.SETTING_UPDATE,
        targetType: "Setting",
        targetId: key,
        targetLabel: SETTINGS_BY_KEY.get(key)?.label ?? key,
        metadata: { before: previousValuesByKey.get(key) ?? null, after: value },
      });
    }

    res.json({ definitions: SETTINGS, values: await getAllSettings() });
  })
);

// ---------------------------------------------------------------------------
// Términos y Privacidad — editable desde el panel para no depender de un
// despliegue cada vez que legal pida un cambio de redacción. GET público en
// legal.router.ts (el modal de aceptación y /terms, /privacy lo leen sin
// sesión); acá solo la escritura, DEV-only por ser contenido legal sensible.
// ---------------------------------------------------------------------------

const legalDocumentUpdateSchema = z.object({
  content: z.string().trim().min(1).max(50_000),
});

router.put(
  "/legal/:type",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const type = req.params.type.toUpperCase();
    if (type !== "TERMS" && type !== "PRIVACY") throw new HttpError(404, "Not found");
    const { content } = legalDocumentUpdateSchema.parse(req.body);

    const actor = await prisma.user.findUnique({ where: { id: req.userId as string }, select: { email: true } });
    const result = await setLegalContent(type, content, actor?.email ?? "desconocido");

    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      actorEmail: actor?.email,
      action: AUDIT_ACTIONS.LEGAL_DOCUMENT_UPDATE,
      targetType: "LegalDocument",
      targetId: type,
      targetLabel: type === "TERMS" ? "Términos y Condiciones" : "Política de Privacidad",
    });

    res.json(result);
  })
);

// ---------------------------------------------------------------------------
// Gestión de cuentas
//
// Antes solo se podía actuar sobre alguien que apareciera en un reporte, así
// que un usuario con un problema (por ejemplo, sin poder verificar su correo
// porque el proveedor de email estaba caído) no tenía solución posible desde el
// panel: había que entrar a la base de datos a mano.
// ---------------------------------------------------------------------------

const PAGE_SIZE = 20;

const userSearchSchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  optOut: z.coerce.boolean().optional(),
});

// Sin `q` se navega el directorio completo, paginado — antes esta ruta era
// solo un buscador (la página quedaba en blanco hasta escribir algo), que
// tenía sentido para "resolverle un problema puntual a alguien" pero se
// sentía roto como pantalla de "Cuentas" en general.
router.get(
  "/users",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const { q, page, optOut } = userSearchSchema.parse(req.query);

    // "Cuentas" es gente real que entra a la app — ni personajes (María
    // José, los de ambiente) ni cuentas de equipo (ADMIN/DEV, que ya tienen
    // su propia sección en "Cuentas de equipo") deberían mezclarse acá ni
    // contar para la paginación.
    const where: Prisma.UserWhereInput = {
      isNpc: false,
      role: "USER",
      ...(optOut ? { marketingOptOut: true } : {}),
      ...(q
        ? {
            // Se busca por correo y por nombre de perfil: el equipo de soporte
            // recibe tanto "no me llega el correo a x@y.com" como "la cuenta de
            // Mariana no puede entrar".
            OR: [
              { email: { contains: q, mode: "insensitive" } },
              { profile: { name: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          id: true,
          email: true,
          role: true,
          emailVerified: true,
          phone: true,
          suspendedAt: true,
          pendingDeletionAt: true,
          marketingOptOut: true,
          marketingOptOutAt: true,
          createdAt: true,
          profile: { select: { name: true, country: true, city: true } },
        },
      }),
      prisma.user.count({ where }),
    ]);

    res.json({ users: rows, page, pageSize: PAGE_SIZE, total });
  })
);

// Marca el correo como verificado sin que el usuario reciba nada. Es la salida
// de emergencia para el caso real que dejó cuentas encerradas: el login exige
// emailVerified, y si el envío de correo falla no hay ningún otro camino.
router.post(
  "/users/:id/verify-email",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const target = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { id: true, email: true, emailVerified: true },
    });
    if (!target) throw new HttpError(404, "User not found");
    if (target.emailVerified) {
      res.json({ id: target.id, emailVerified: true });
      return;
    }

    const user = await prisma.user.update({
      where: { id: target.id },
      data: { emailVerified: true, emailVerificationCode: null, emailVerificationExpiresAt: null },
      select: { id: true, emailVerified: true },
    });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.USER_VERIFY_EMAIL,
      targetType: "User",
      targetId: target.id,
      targetLabel: target.email,
    });
    res.json(user);
  })
);

// Cierra la sesión en todos los dispositivos subiendo tokenVersion, que es lo
// que /auth/refresh compara. Útil ante una cuenta comprometida: suspender
// impide entrar de nuevo, pero no invalida la sesión que ya está abierta.
router.post(
  "/users/:id/force-logout",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const target = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { id: true, email: true },
    });
    if (!target) throw new HttpError(404, "User not found");

    const user = await prisma.user.update({
      where: { id: target.id },
      data: { tokenVersion: { increment: 1 } },
      select: { id: true, tokenVersion: true },
    });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.USER_FORCE_LOGOUT,
      targetType: "User",
      targetId: target.id,
      targetLabel: target.email,
    });
    res.json(user);
  })
);

// ADMIN y DEV: expone lo que la IA cree sobre esta persona (confianza,
// interés, resumen, promesas) y la conversación real con el personaje
// destacado — mientras no haya traspaso (ver npcHandoff.ts), este es el
// ÚNICO lugar donde el equipo puede revisar una relación en curso. Un
// usuario real puede tener como máximo un puñado de estas (una por cada NPC
// con matchBehavior FEATURED_MATCH que le haya escrito), normalmente una
// sola. Antes era DEV-only; se abrió a ADMIN a pedido explícito.
router.get(
  "/users/:id/npc-conversations",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const realUserId = req.params.id;
    const relationships = await prisma.npcRelationship.findMany({
      where: { realUserId },
      orderBy: { updatedAt: "desc" },
      include: { npcUser: { select: { id: true, profile: { select: { name: true } } } } },
    });

    const conversations = await Promise.all(
      relationships.map(async (relationship) => {
        const match = await prisma.match.findFirst({
          where: {
            OR: [
              { userAId: relationship.npcUserId, userBId: realUserId },
              { userAId: realUserId, userBId: relationship.npcUserId },
            ],
          },
          select: { id: true },
        });

        const messages = match
          ? await prisma.message.findMany({
              where: { matchId: match.id },
              orderBy: { createdAt: "asc" },
              take: 300,
              select: { id: true, senderId: true, body: true, translatedBody: true, createdAt: true },
            })
          : [];

        return {
          npcName: relationship.npcUser.profile?.name ?? "Personaje",
          trust: relationship.trust,
          interest: relationship.interest,
          comfort: relationship.comfort,
          summary: relationship.summary,
          keyFacts: relationship.keyFacts,
          promises: relationship.promises,
          lastSummaryFailed: relationship.lastSummaryFailed,
          phoneSharedAt: relationship.phoneSharedAt,
          updatedAt: relationship.updatedAt,
          messages: messages.map((m) => ({
            id: m.id,
            fromNpc: m.senderId === relationship.npcUserId,
            body: m.body,
            translatedBody: m.translatedBody,
            createdAt: m.createdAt,
          })),
        };
      })
    );

    res.json(conversations);
  })
);

// Lista de personas reales que han hablado con un personaje puntual (hoy,
// solo tiene sentido para el destacado con matchBehavior FEATURED_MATCH) —
// el inverso de la ruta de arriba: en vez de "las conversaciones de esta
// persona", "quién le ha escrito a este personaje". Solo lo esencial para
// una lista (foto, nombre, confianza) — el detalle completo de cada
// conversación se pide con la ruta de arriba, reusando el mismo panel.
router.get(
  "/npcs/:npcUserId/conversation-list",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const relationships = await prisma.npcRelationship.findMany({
      where: { npcUserId: req.params.npcUserId },
      orderBy: { updatedAt: "desc" },
      include: {
        realUser: {
          select: {
            id: true,
            profile: { select: { name: true } },
            photos: { orderBy: [{ isPrimary: "desc" }, { order: "asc" }], take: 1, select: { url: true } },
          },
        },
      },
    });

    const people = await Promise.all(
      relationships.map(async (r) => ({
        userId: r.realUserId,
        name: r.realUser.profile?.name ?? null,
        photoUrl: r.realUser.photos[0] ? await toPublicPhotoUrl(r.realUser.photos[0].url) : null,
        trust: r.trust,
        phoneSharedAt: r.phoneSharedAt,
        updatedAt: r.updatedAt,
      }))
    );

    res.json(people);
  })
);

// Solo DEV: a quién ya le dio like al personaje destacado pero todavía está
// esperando en la cola (npcSwipeScheduler.ts) a que se cumpla su "dueAt"
// aleatorio (hasta 3h, ver swipes.router.ts) — para poder probar el flujo
// completo de match + apertura de conversación sin esperar en vivo.
router.get(
  "/npcs/:npcUserId/pending-matches",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const rows = await prisma.npcSwipeQueue.findMany({
      where: { npcUserId: req.params.npcUserId, action: "LIKE", status: "PENDING" },
      orderBy: { dueAt: "asc" },
      include: {
        realUser: {
          select: {
            id: true,
            email: true,
            profile: { select: { name: true } },
            photos: { orderBy: [{ isPrimary: "desc" }, { order: "asc" }], take: 1, select: { url: true } },
          },
        },
      },
    });

    const pending = await Promise.all(
      rows.map(async (r) => ({
        queueId: r.id,
        userId: r.realUserId,
        name: r.realUser.profile?.name ?? null,
        email: r.realUser.email,
        photoUrl: r.realUser.photos[0] ? await toPublicPhotoUrl(r.realUser.photos[0].url) : null,
        dueAt: r.dueAt,
        createdAt: r.createdAt,
      }))
    );

    res.json(pending);
  })
);

// Adelanta un match pendiente: en vez de duplicar la lógica de creación de
// match/notificación/correo (npcSwipeScheduler.ts), solo mueve "dueAt" al
// presente — el próximo tick del scheduler (máximo 15s) lo resuelve exactamente
// igual que si el tiempo real ya hubiera pasado, con el mismo camino que
// cualquier match real.
router.post(
  "/npc-swipe-queue/:id/expedite",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const row = await prisma.npcSwipeQueue.findUnique({ where: { id: req.params.id } });
    if (!row) throw new HttpError(404, "No encontrado");
    if (row.action !== "LIKE") throw new HttpError(400, "Esta fila no es un like pendiente de match");
    if (row.status !== "PENDING") throw new HttpError(409, "Ya se está procesando, espera unos segundos");

    await prisma.npcSwipeQueue.update({ where: { id: row.id }, data: { dueAt: new Date() } });

    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.NPC_MATCH_EXPEDITE,
      targetType: "NpcSwipeQueue",
      targetId: row.id,
      metadata: { npcUserId: row.npcUserId, realUserId: row.realUserId },
    });

    res.json({ ok: true });
  })
);

// Ficha de actividad — todo lo que una cuenta hizo (o le hicieron) en un solo
// lugar, para soporte/moderación. ADMIN también puede verla (a diferencia de
// npc-conversations arriba, que expone resúmenes/estado interno de la IA y
// se queda DEV-only) — esto es historial de acciones normales de la app.
router.get(
  "/users/:id/activity",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        email: true,
        role: true,
        isNpc: true,
        emailVerified: true,
        suspendedAt: true,
        createdAt: true,
        profile: { select: { name: true, country: true, city: true } },
      },
    });
    if (!user) throw new HttpError(404, "User not found");
    const activity = await getUserActivityTimeline(user.id);
    res.json({ user, ...activity });
  })
);

// ---------------------------------------------------------------------------
// Moderación de chat — acceso completo a cualquier conversación de una
// persona real (no solo reportadas), decisión explícita del equipo para
// poder investigar proactivamente. DEV-only, mismo criterio que
// npc-conversations arriba: esto expone contenido privado de chats reales,
// no historial de acciones normales de la app. Cada apertura de conversación
// y cada borrado quedan en el log de auditoría por la sensibilidad de
// privacidad que implica el acceso completo.
// ---------------------------------------------------------------------------

router.get(
  "/users/:id/matches",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const userId = req.params.id;
    const matches = await prisma.match.findMany({
      where: { OR: [{ userAId: userId }, { userBId: userId }] },
      orderBy: { createdAt: "desc" },
      include: {
        userA: { select: { id: true, isNpc: true, profile: { select: { name: true } } } },
        userB: { select: { id: true, isNpc: true, profile: { select: { name: true } } } },
        _count: { select: { messages: true } },
      },
    });

    res.json(
      matches.map((match) => {
        const other = match.userAId === userId ? match.userB : match.userA;
        return {
          id: match.id,
          status: match.status,
          createdAt: match.createdAt,
          unmatchedAt: match.unmatchedAt,
          messageCount: match._count.messages,
          otherUser: { id: other.id, name: other.profile?.name ?? null, isNpc: other.isNpc },
        };
      })
    );
  })
);

router.get(
  "/matches/:id/messages",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const match = await prisma.match.findUnique({
      where: { id: req.params.id },
      include: {
        userA: { select: { id: true, isNpc: true, profile: { select: { name: true } } } },
        userB: { select: { id: true, isNpc: true, profile: { select: { name: true } } } },
      },
    });
    if (!match) throw new HttpError(404, "Match not found");

    const messages = await prisma.message.findMany({
      where: { matchId: match.id },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        senderId: true,
        body: true,
        translatedBody: true,
        translatedLang: true,
        createdAt: true,
        readAt: true,
      },
    });

    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.CONVERSATION_VIEW,
      targetType: "Match",
      targetId: match.id,
      targetLabel: `${match.userA.profile?.name ?? match.userA.id} ↔ ${match.userB.profile?.name ?? match.userB.id}`,
    });

    res.json({
      id: match.id,
      status: match.status,
      userA: { id: match.userA.id, name: match.userA.profile?.name ?? null, isNpc: match.userA.isNpc },
      userB: { id: match.userB.id, name: match.userB.profile?.name ?? null, isNpc: match.userB.isNpc },
      messages,
    });
  })
);

router.delete(
  "/messages/:id",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const message = await prisma.message.findUnique({
      where: { id: req.params.id },
      select: { id: true, matchId: true, body: true },
    });
    if (!message) throw new HttpError(404, "Message not found");

    await prisma.message.delete({ where: { id: message.id } });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.MESSAGE_DELETE,
      targetType: "Message",
      targetId: message.id,
      targetLabel: message.body.slice(0, 140),
      metadata: { matchId: message.matchId },
    });
    res.status(204).end();
  })
);

const errorsQuerySchema = z.object({
  // Por defecto solo lo activo — Resueltos/Ignorados no compiten por
  // atención salvo que se pidan explícitamente.
  status: z.enum(["OPEN", "INVESTIGATING", "RESOLVED", "IGNORED", "ALL"]).default("OPEN"),
});

router.get(
  "/errors",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const { status } = errorsQuerySchema.parse(req.query);
    // "OPEN" en el filtro trae OPEN + INVESTIGATING — ambos son "todavía
    // activo", solo Resuelto/Ignorado quedan afuera del default.
    const activeStatuses: ("OPEN" | "INVESTIGATING")[] = ["OPEN", "INVESTIGATING"];
    const where: Prisma.ErrorLogWhereInput =
      status === "ALL" ? {} : status === "OPEN" ? { status: { in: activeStatuses } } : { status };

    // `stack` puede pesar varios KB por fila — se manda solo cuando se pide
    // el detalle de un error puntual (ver GET /errors/:id), no en la lista.
    const errors = await prisma.errorLog.findMany({
      where,
      orderBy: { lastSeenAt: "desc" },
      take: 100,
      select: {
        id: true,
        message: true,
        path: true,
        method: true,
        userId: true,
        createdAt: true,
        status: true,
        occurrenceCount: true,
        lastSeenAt: true,
      },
    });
    res.json(errors);
  })
);

router.get(
  "/errors/:id",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const error = await prisma.errorLog.findUnique({ where: { id: req.params.id } });
    if (!error) throw new HttpError(404, "Error not found");
    res.json(error);
  })
);

router.post(
  "/errors/:id/diagnose",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const error = await prisma.errorLog.findUnique({ where: { id: req.params.id } });
    if (!error) throw new HttpError(404, "Error not found");
    const diagnosis = await diagnoseError({
      message: error.message,
      stack: error.stack,
      path: error.path,
      method: error.method,
      occurrenceCount: error.occurrenceCount,
    });
    res.json({ diagnosis });
  })
);

router.patch(
  "/errors/:id/status",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const { status } = z
      .object({ status: z.enum(["OPEN", "INVESTIGATING", "RESOLVED", "IGNORED"]) })
      .parse(req.body);
    const existing = await prisma.errorLog.findUnique({
      where: { id: req.params.id },
      select: { id: true, message: true, status: true },
    });
    if (!existing) throw new HttpError(404, "Error not found");
    const error = await prisma.errorLog.update({ where: { id: existing.id }, data: { status } });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.ERROR_STATUS_UPDATE,
      targetType: "ErrorLog",
      targetId: existing.id,
      targetLabel: existing.message.slice(0, 140),
      metadata: { before: existing.status, after: status },
    });
    res.json(error);
  })
);

router.delete(
  "/errors/:id",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const deleted = await prisma.errorLog.delete({ where: { id: req.params.id } });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.ERROR_DELETE,
      targetType: "ErrorLog",
      targetId: deleted.id,
      targetLabel: deleted.message.slice(0, 140),
    });
    res.status(204).send();
  })
);

const handoffsQuerySchema = z.object({
  status: z.enum(["PENDING", "SENDING", "SENT", "FAILED", "ALL"]).default("ALL"),
});

router.get(
  "/handoffs",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const { status } = handoffsQuerySchema.parse(req.query);
    const where: Prisma.NpcHandoffWhereInput = status === "ALL" ? {} : { status };

    // El payload puede pesar (resumen + hechos clave) — se manda solo en el
    // detalle (ver GET /handoffs/:id), no en la lista.
    const handoffs = await prisma.npcHandoff.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        externalId: true,
        status: true,
        attempts: true,
        error: true,
        sentAt: true,
        createdAt: true,
        matchId: true,
        npcUser: { select: { profile: { select: { name: true } } } },
        realUser: { select: { profile: { select: { name: true } } } },
      },
    });
    res.json(
      handoffs.map((h) => ({
        id: h.id,
        // El "handoff_id" que Sara realmente ve (ver buildHandoffContract) —
        // se expone acá para poder ubicar en el panel un traspaso que Sara
        // reporte por su ID, ya que no es el mismo valor que `id`.
        externalId: h.externalId,
        status: h.status,
        attempts: h.attempts,
        error: h.error,
        sentAt: h.sentAt,
        createdAt: h.createdAt,
        matchId: h.matchId,
        npcName: h.npcUser.profile?.name ?? null,
        realUserName: h.realUser.profile?.name ?? null,
      }))
    );
  })
);

router.get(
  "/handoffs/:id",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const handoff = await prisma.npcHandoff.findUnique({
      where: { id: req.params.id },
      include: {
        npcUser: { select: { profile: { select: { name: true } } } },
        realUser: { select: { profile: { select: { name: true } } } },
      },
    });
    if (!handoff) throw new HttpError(404, "Handoff not found");

    const { npcUser, realUser, ...rest } = handoff;
    res.json({ ...rest, npcName: npcUser.profile?.name ?? null, realUserName: realUser.profile?.name ?? null });
  })
);

router.post(
  "/handoffs/:id/retry",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const existing = await prisma.npcHandoff.findUnique({
      where: { id: req.params.id },
      select: { status: true, externalId: true },
    });
    if (!existing) throw new HttpError(404, "Handoff not found");
    if (existing.status !== "FAILED") throw new HttpError(400, "Solo se puede reintentar un traspaso fallido");

    const handoff = await prisma.npcHandoff.update({
      where: { id: req.params.id },
      data: { status: "PENDING", attempts: 0, error: null, claimedAt: null },
    });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.HANDOFF_RETRY,
      targetType: "NpcHandoff",
      targetId: req.params.id,
      targetLabel: existing.externalId,
    });
    res.json(handoff);
  })
);

// Envío manual e inmediato de un traspaso existente, marcado `test: true` en
// el contrato — a pedido del equipo de Sara, para la primera prueba
// end-to-end sin necesitar un ambiente de staging aparte. Deliberadamente
// NO toca status/attempts/sentAt/error de la fila real (no es un reintento,
// es una copia de prueba que se manda aparte) y responde con el resultado
// (incluido el conversationCode de Sara, si vino) directo al panel, en vez
// de encolarlo para que el scheduler lo recoja después.
router.post(
  "/handoffs/:id/send-test",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const handoff = await prisma.npcHandoff.findUnique({
      where: { id: req.params.id },
      select: { externalId: true, npcUserId: true, realUserId: true, createdAt: true, payload: true },
    });
    if (!handoff) throw new HttpError(404, "Handoff not found");

    const url = await getStringSetting("handoff_endpoint_url");
    if (!url) throw new HttpError(400, "No hay una URL de traspaso configurada en Configuración.");

    const contract = buildHandoffContract(handoff, { test: true });
    try {
      const { conversationCode } = await deliverHandoffContract(url, contract);
      res.json({ ok: true, contract, conversationCode });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new HttpError(502, `Sara respondió con error: ${message}`);
    }
  })
);

const supportThreadsQuerySchema = z.object({
  status: z.enum(["OPEN", "RESOLVED", "ALL"]).default("OPEN"),
});

router.get(
  "/support/threads",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const { status } = supportThreadsQuerySchema.parse(req.query);
    const where: Prisma.SupportThreadWhereInput = status === "ALL" ? {} : { status };

    const threads = await prisma.supportThread.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: 200,
      include: {
        user: { select: { email: true, profile: { select: { name: true } } } },
        messages: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });

    res.json(
      threads.map((t) => ({
        id: t.id,
        status: t.status,
        updatedAt: t.updatedAt,
        userName: t.user.profile?.name ?? t.user.email,
        lastMessage: t.messages[0] ?? null,
      }))
    );
  })
);

router.get(
  "/support/threads/:id",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const thread = await prisma.supportThread.findUnique({
      where: { id: req.params.id },
      include: {
        user: { select: { email: true, profile: { select: { name: true } } } },
        messages: { orderBy: { createdAt: "asc" } },
      },
    });
    if (!thread) throw new HttpError(404, "Thread not found");
    const { user, ...rest } = thread;
    res.json({ ...rest, userName: user.profile?.name ?? user.email, userEmail: user.email });
  })
);

router.post(
  "/support/threads/:id/reply",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const { body } = z.object({ body: z.string().trim().min(1).max(2000) }).parse(req.body);
    const thread = await prisma.supportThread.findUnique({
      where: { id: req.params.id },
      include: { user: { select: { email: true } } },
    });
    if (!thread) throw new HttpError(404, "Thread not found");

    const message = await prisma.supportMessage.create({
      data: { threadId: thread.id, fromUser: false, body },
    });
    await prisma.supportThread.update({ where: { id: thread.id }, data: { updatedAt: new Date() } });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.SUPPORT_REPLY,
      targetType: "SupportThread",
      targetId: thread.id,
      targetLabel: thread.user.email,
      metadata: { body: body.slice(0, 300) },
    });

    res.status(201).json(message);
  })
);

router.post(
  "/support/threads/:id/status",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const { status } = z.object({ status: z.enum(["OPEN", "RESOLVED"]) }).parse(req.body);
    const existing = await prisma.supportThread.findUnique({
      where: { id: req.params.id },
      select: { id: true, status: true, user: { select: { email: true } } },
    });
    if (!existing) throw new HttpError(404, "Thread not found");
    const thread = await prisma.supportThread.update({ where: { id: existing.id }, data: { status } });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.SUPPORT_STATUS_UPDATE,
      targetType: "SupportThread",
      targetId: existing.id,
      targetLabel: existing.user.email,
      metadata: { before: existing.status, after: status },
    });
    res.json(thread);
  })
);

// Techo de seguridad, no paginación real — el roster de NPCs lo crea el
// equipo a mano (no crece con el tráfico de usuarios), así que esto es solo
// para no devolver una lista sin límite si algún día crece mucho más de lo
// esperado.
const NPC_LIST_CAP = 500;

router.get(
  "/npcs",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const npcUsers = await prisma.user.findMany({
      where: { isNpc: true },
      include: { profile: true, npcProfile: true, photos: { where: { isPrimary: true }, take: 1 } },
      orderBy: { createdAt: "asc" },
      take: NPC_LIST_CAP,
    });
    const npcIds = npcUsers.map((npcUser) => npcUser.id);

    // Antes esto era 1 + 2N consultas (un count + un findFirst por NPC, en un
    // Promise.all) — con un roster grande eso es cientos de round-trips a la
    // base de datos en un solo cargue de página. Acá son 2 consultas fijas,
    // sin importar cuántos NPCs haya.
    const [messageCounts, lastMessages] = await Promise.all([
      prisma.message.groupBy({ by: ["senderId"], where: { senderId: { in: npcIds } }, _count: { _all: true } }),
      prisma.message.groupBy({ by: ["senderId"], where: { senderId: { in: npcIds } }, _max: { createdAt: true } }),
    ]);
    const messageCountBySender = new Map(messageCounts.map((row) => [row.senderId, row._count._all]));
    const lastActiveBySender = new Map(lastMessages.map((row) => [row.senderId, row._max.createdAt]));

    const isDev = req.userRole === "DEV";

    const npcs = await Promise.all(
      npcUsers.map(async (npcUser) => {
        const rawPhotoUrl = npcUser.photos[0]?.url ?? null;
        return {
          id: npcUser.id,
          email: npcUser.email,
          name: npcUser.profile?.name ?? null,
          createdAt: npcUser.createdAt,
          messageCount: messageCountBySender.get(npcUser.id) ?? 0,
          lastActiveAt: lastActiveBySender.get(npcUser.id) ?? null,
          archetype: npcUser.npcProfile?.archetype ?? null,
          active: npcUser.npcProfile?.active ?? true,
          matchBehavior: npcUser.npcProfile?.matchBehavior ?? "DECORATIVE_REJECT",
          // Para la vista de galería de bots decorativos (frontend/src/pages/DecorativeBotsPage.tsx) —
          // inofensivo para el resto de listas que ya ignoran estos campos.
          photoUrl: rawPhotoUrl ? await toPublicPhotoUrl(rawPhotoUrl) : null,
          birthdate: npcUser.profile?.birthdate ?? null,
          country: npcUser.profile?.country ?? null,
          city: npcUser.profile?.city ?? null,
          ...(isDev && {
            systemPrompt: npcUser.npcProfile?.systemPrompt,
            replyDelayMinMs: npcUser.npcProfile?.replyDelayMinMs,
            replyDelayMaxMs: npcUser.npcProfile?.replyDelayMaxMs,
          }),
        };
      })
    );

    res.json(npcs);
  })
);

router.get(
  "/npcs/:id",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const npcUser = await prisma.user.findUnique({
      where: { id: req.params.id },
      include: { profile: { include: { interests: true } }, npcProfile: true },
    });
    if (!npcUser || !npcUser.isNpc) throw new HttpError(404, "Personaje no encontrado");
    res.json(toNpcDetail(npcUser));
  })
);

router.get(
  "/npcs/:id/metrics",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const npcId = req.params.id;
    const npcUser = await prisma.user.findUnique({ where: { id: npcId } });
    if (!npcUser || !npcUser.isNpc) throw new HttpError(404, "Personaje no encontrado");

    const matches = await prisma.match.findMany({
      where: { OR: [{ userAId: npcId }, { userBId: npcId }] },
      select: { id: true, status: true, unmatchedAt: true },
    });
    const matchIds = matches.map((match) => match.id);

    const [messagesSent, messagesReceived, likesReceived, lastMessage, allMessages] = await Promise.all([
      prisma.message.count({ where: { senderId: npcId } }),
      prisma.message.count({ where: { matchId: { in: matchIds }, senderId: { not: npcId } } }),
      prisma.swipe.count({ where: { toUserId: npcId, action: "LIKE" } }),
      prisma.message.findFirst({
        where: { senderId: npcId },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
      // Antes esto traía el historial completo de mensajes de todos los matches
      // del NPC, sin límite — para uno popular con miles de mensajes eso crece
      // para siempre y termina cargando todo en memoria en cada clic de "Ver
      // métricas". Se toma una muestra acotada de los más recientes: sigue
      // dando un promedio representativo de latencia sin ese crecimiento sin
      // techo.
      prisma.message.findMany({
        where: { matchId: { in: matchIds } },
        orderBy: { createdAt: "desc" },
        take: 2000,
        select: { matchId: true, senderId: true, createdAt: true },
      }),
    ]);

    // Latencia real de respuesta: para cada mensaje del NPC, se busca el mensaje
    // inmediatamente anterior en el mismo match — si ese anterior es del humano,
    // la diferencia de tiempo es una respuesta real medida (no el delay configurado).
    const latenciesMs: number[] = [];
    const previousByMatch = new Map<string, { senderId: string; createdAt: Date }>();
    for (const message of [...allMessages].reverse()) {
      const previous = previousByMatch.get(message.matchId);
      if (previous && previous.senderId !== npcId && message.senderId === npcId) {
        latenciesMs.push(message.createdAt.getTime() - previous.createdAt.getTime());
      }
      previousByMatch.set(message.matchId, { senderId: message.senderId, createdAt: message.createdAt });
    }
    const avgReplyLatencyMs = latenciesMs.length
      ? Math.round(latenciesMs.reduce((sum, ms) => sum + ms, 0) / latenciesMs.length)
      : null;

    res.json({
      matchesTotal: matches.filter((match) => !match.unmatchedAt).length,
      matchesActive: matches.filter((match) => !match.unmatchedAt && match.status === "ACTIVE").length,
      matchesPending: matches.filter((match) => !match.unmatchedAt && match.status === "PENDING").length,
      messagesSent,
      messagesReceived,
      likesReceived,
      avgReplyLatencyMs,
      lastActiveAt: lastMessage?.createdAt ?? null,
    });
  })
);

router.post(
  "/npcs",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const input = npcProfileSchema.parse(req.body);

    // Un bot decorativo sin intenciones queda invisible en Explorar: esa ruta
    // exige `intentions.has(intention)` y solo el destacado se salta el filtro
    // (discovery.router.ts). El panel de decorativos nunca manda el campo, así
    // que se rellena acá y no en el formulario — el objetivo de estos bots es
    // justamente poblar las pestañas, y depender de que el cliente se acuerde
    // hacía que se crearan mudos sin que nadie lo notara.
    const intentions =
      input.matchBehavior === "DECORATIVE_REJECT" && input.intentions.length === 0
        ? (["RELATIONSHIP", "CASUAL", "INTERCULTURAL", "NEW_EXPERIENCES"] as const)
        : input.intentions;

    const npcUser = await prisma.user.create({
      data: {
        email: generateNpcEmail(input.name),
        emailVerified: true,
        // Un personaje (destacado o decorativo) nunca pasa por el flujo real
        // de selfie/documento — no tendría sentido pedírselo a un bot, y
        // dejarlo pendiente lo mostraría como "sin verificar" frente a
        // usuarios reales, que es justo lo contrario del efecto buscado.
        selfieVerifiedAt: new Date(),
        idVerifiedAt: new Date(),
        isNpc: true,
        profile: {
          create: {
            name: input.name,
            birthdate: input.birthdate,
            gender: input.gender,
            bio: input.bio,
            country: input.country || null,
            city: input.city || null,
            preferredGenders: [],
            customTags: input.customTags,
            intentions: [...intentions],
            primaryLanguage: input.primaryLanguage,
            otherLanguages: input.otherLanguages,
            interests: { connect: input.interestIds.map((id) => ({ id })) },
          },
        },
        npcProfile: {
          create: {
            archetype: input.archetype,
            personality: input.personality,
            backstory: input.backstory,
            motivation: input.motivation,
            secrets: input.secrets,
            conversationStyle: input.conversationStyle,
            likes: input.likes,
            dislikes: input.dislikes,
            knowledgeTopics: input.knowledgeTopics,
            lifeGoals: input.lifeGoals,
            fears: input.fears,
            insecurities: input.insecurities,
            appGoals: input.appGoals,
            boundaryTopics: input.boundaryTopics,
            discomfortTriggers: input.discomfortTriggers,
            lifestyle: input.lifestyle,
            mutableTraits: input.mutableTraits,
            immutableTraits: input.immutableTraits,
            appearance: input.appearance,
            socialCircle: input.socialCircle,
            definingEvents: input.definingEvents,
            systemPrompt: input.systemPrompt,
            replyDelayMinMs: input.replyDelayMinMs,
            replyDelayMaxMs: input.replyDelayMaxMs,
            active: input.active,
            matchBehavior: input.matchBehavior,
            // Cadena vacía se guarda como null: "sin número" es ausencia, no
            // un número vacío que canSharePhone tendría que interpretar.
            contactPhone: input.contactPhone || null,
            phoneTrustThreshold: input.phoneTrustThreshold,
            saraCharacterCode: input.saraCharacterCode || null,
          },
        },
      },
      include: { profile: { include: { interests: true } }, npcProfile: true },
    });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.NPC_CREATE,
      targetType: "User",
      targetId: npcUser.id,
      targetLabel: input.name,
      metadata: { archetype: input.archetype, matchBehavior: input.matchBehavior },
    });

    res.status(201).json(toNpcDetail(npcUser));
  })
);

router.put(
  "/npcs/:id",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const existing = await prisma.user.findUnique({
      where: { id: req.params.id },
      include: {
        profile: { select: { name: true } },
        npcProfile: { select: { active: true, matchBehavior: true } },
      },
    });
    if (!existing || !existing.isNpc) throw new HttpError(404, "Personaje no encontrado");

    const input = npcProfileSchema.parse(req.body);

    await prisma.$transaction([
      prisma.profile.update({
        where: { userId: existing.id },
        data: {
          name: input.name,
          birthdate: input.birthdate,
          gender: input.gender,
          bio: input.bio,
          country: input.country || null,
          city: input.city || null,
          customTags: input.customTags,
          intentions: input.intentions,
          primaryLanguage: input.primaryLanguage,
          otherLanguages: input.otherLanguages,
          interests: { set: input.interestIds.map((id) => ({ id })) },
        },
      }),
      prisma.npcProfile.update({
        where: { userId: existing.id },
        data: {
          archetype: input.archetype,
          personality: input.personality,
          backstory: input.backstory,
          motivation: input.motivation,
          secrets: input.secrets,
          conversationStyle: input.conversationStyle,
          likes: input.likes,
          dislikes: input.dislikes,
          knowledgeTopics: input.knowledgeTopics,
          lifeGoals: input.lifeGoals,
          fears: input.fears,
          insecurities: input.insecurities,
          appGoals: input.appGoals,
          boundaryTopics: input.boundaryTopics,
          discomfortTriggers: input.discomfortTriggers,
          lifestyle: input.lifestyle,
          mutableTraits: input.mutableTraits,
          immutableTraits: input.immutableTraits,
          appearance: input.appearance,
          socialCircle: input.socialCircle,
          definingEvents: input.definingEvents,
          systemPrompt: input.systemPrompt,
          replyDelayMinMs: input.replyDelayMinMs,
          replyDelayMaxMs: input.replyDelayMaxMs,
          active: input.active,
          matchBehavior: input.matchBehavior,
          contactPhone: input.contactPhone || null,
          phoneTrustThreshold: input.phoneTrustThreshold,
          saraCharacterCode: input.saraCharacterCode || null,
        },
      }),
    ]);

    const npcUser = await prisma.user.findUniqueOrThrow({
      where: { id: existing.id },
      include: { profile: { include: { interests: true } }, npcProfile: true },
    });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.NPC_UPDATE,
      targetType: "User",
      targetId: existing.id,
      targetLabel: input.name,
      metadata: {
        before: { name: existing.profile?.name, active: existing.npcProfile?.active, matchBehavior: existing.npcProfile?.matchBehavior },
        after: { name: input.name, active: input.active, matchBehavior: input.matchBehavior },
      },
    });

    res.json(toNpcDetail(npcUser));
  })
);

// Prender/apagar un personaje sin pasar por el editor completo — pensado
// para el pool de bots decorativos (DecorativeBotsPage.tsx), donde antes la
// única acción disponible era borrarlo del todo. Apagar deja el registro
// (fotos, historial de swipes/matches si los tuvo) intacto; el bot
// simplemente deja de aparecer en discovery hasta que se vuelva a activar.
router.patch(
  "/npcs/:id/active",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const { active } = z.object({ active: z.boolean() }).parse(req.body);
    const existing = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { id: true, isNpc: true, profile: { select: { name: true } }, npcProfile: { select: { active: true } } },
    });
    if (!existing || !existing.isNpc) throw new HttpError(404, "Personaje no encontrado");

    const npcProfile = await prisma.npcProfile.update({ where: { userId: existing.id }, data: { active } });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.NPC_ACTIVE_TOGGLE,
      targetType: "User",
      targetId: existing.id,
      targetLabel: existing.profile?.name ?? existing.id,
      metadata: { before: existing.npcProfile?.active, after: active },
    });
    res.json({ active: npcProfile.active });
  })
);

router.delete(
  "/npcs/:id",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const existing = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { id: true, isNpc: true, profile: { select: { name: true } } },
    });
    if (!existing || !existing.isNpc) throw new HttpError(404, "Personaje no encontrado");

    // Cascade en User -> Profile/NpcProfile/Photo/Swipe/NpcSwipeQueue ya está
    // declarado en el schema (onDelete: Cascade) — borrar el User alcanza.
    await prisma.user.delete({ where: { id: existing.id } });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.NPC_DELETE,
      targetType: "User",
      targetId: existing.id,
      targetLabel: existing.profile?.name ?? existing.id,
    });
    res.status(204).send();
  })
);

// Lista completa (no solo la principal) — el editor del personaje
// destacado y la galería de bots decorativos la piden bajo demanda al
// abrir la gestión de fotos de un personaje puntual, para no traer todas
// las fotos de todos los personajes en el listado general.
router.get(
  "/npcs/:id/photos",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const npcUser = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true, isNpc: true } });
    if (!npcUser || !npcUser.isNpc) throw new HttpError(404, "Personaje no encontrado");

    const photos = await prisma.photo.findMany({
      where: { userId: npcUser.id },
      orderBy: { order: "asc" },
    });
    res.json(await Promise.all(photos.map(async (photo) => ({ ...photo, url: await toPublicPhotoUrl(photo.url) }))));
  })
);

// No existía ningún endpoint de fotos para NPCs — el único (POST
// /profile/photos) siempre sube al usuario autenticado, sin parámetro de
// usuario objetivo, así que no sirve para subir "en nombre de" un NPC.
router.post(
  "/npcs/:id/photos",
  requireAuth,
  requireRole("DEV"),
  uploadPhoto,
  asyncHandler(async (req, res) => {
    const npcUser = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { id: true, isNpc: true, profile: { select: { name: true } } },
    });
    if (!npcUser || !npcUser.isNpc) throw new HttpError(404, "Personaje no encontrado");
    if (!req.file) throw new HttpError(400, "Missing photo file");

    const userId = npcUser.id;
    const url = await resolvePhotoUrl(req.file);
    const existingCount = await prisma.photo.count({ where: { userId } });

    const photo = await prisma.photo.create({
      data: { userId, url, order: existingCount, isPrimary: existingCount === 0 },
    });

    if (photo.isPrimary) {
      await prisma.photo.updateMany({
        where: { userId, isPrimary: true, id: { not: photo.id } },
        data: { isPrimary: false },
      });
    }
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.NPC_PHOTO_ADD,
      targetType: "User",
      targetId: userId,
      targetLabel: npcUser.profile?.name ?? userId,
    });

    res.status(201).json({ ...photo, url: await toPublicPhotoUrl(photo.url) });
  })
);

router.delete(
  "/npcs/:id/photos/:photoId",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const photo = await prisma.photo.findUnique({ where: { id: req.params.photoId } });
    if (!photo || photo.userId !== req.params.id) throw new HttpError(404, "Photo not found");

    await prisma.photo.delete({ where: { id: photo.id } });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.NPC_PHOTO_DELETE,
      targetType: "User",
      targetId: photo.userId,
      targetLabel: photo.userId,
    });
    await deletePhotoFile(photo.url);

    if (photo.isPrimary) {
      const nextPrimary = await prisma.photo.findFirst({
        where: { userId: photo.userId },
        orderBy: { order: "asc" },
      });
      if (nextPrimary) {
        await prisma.photo.update({ where: { id: nextPrimary.id }, data: { isPrimary: true } });
      }
    }

    res.status(204).send();
  })
);

router.post(
  "/npcs/suggest",
  requireAuth,
  requireRole("DEV"),
  bedrockAdminLimiter,
  asyncHandler(async (req, res) => {
    if (!bedrockEnabled) {
      throw new HttpError(503, "El asistente de IA no está configurado en este entorno.", "BEDROCK_DISABLED");
    }
    const draft = npcSuggestRequestSchema.parse(req.body);
    try {
      const result = await suggestNpcTraits(draft);
      res.json(result);
    } catch (err) {
      console.error("suggestNpcTraits failed", err);
      throw new HttpError(502, "No se pudieron generar sugerencias, intenta de nuevo.", "BEDROCK_CALL_FAILED");
    }
  })
);

// Versión reducida de /npcs/suggest para bots decorativos: solo identidad +
// bio (5 campos), sin las ~22 claves narrativas de un personaje maestro que
// acá no aplican (no conversan). El único requisito extra es la edad —
// siempre 18-40, forzado con clamp en suggestDecorativeBotProfile — para que
// el dev pueda elegirle fotos que combinen con la edad mostrada.
router.post(
  "/npcs/suggest-decorative",
  requireAuth,
  requireRole("DEV"),
  bedrockAdminLimiter,
  asyncHandler(async (req, res) => {
    if (!bedrockEnabled) {
      throw new HttpError(503, "El asistente de IA no está configurado en este entorno.", "BEDROCK_DISABLED");
    }
    const draft = decorativeBotSuggestRequestSchema.parse(req.body);
    try {
      const result = await suggestDecorativeBotProfile(draft);
      res.json(result);
    } catch (err) {
      console.error("suggestDecorativeBotProfile failed", err);
      throw new HttpError(502, "No se pudieron generar sugerencias, intenta de nuevo.", "BEDROCK_CALL_FAILED");
    }
  })
);

const auditChatSchema = z.object({
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(2000) }))
    .max(40)
    .default([]),
  message: z.string().trim().min(1).max(2000),
});

router.post(
  "/audit-chat",
  requireAuth,
  requireRole("DEV"),
  bedrockAdminLimiter,
  asyncHandler(async (req, res) => {
    if (!bedrockEnabled) {
      throw new HttpError(503, "El asistente de IA no está configurado en este entorno.", "BEDROCK_DISABLED");
    }
    const { history, message } = auditChatSchema.parse(req.body);
    const fullHistory: AuditChatTurn[] = [...history, { role: "user", content: message }];

    try {
      const context = await gatherSystemAuditContext();
      const reply = await auditChatReply(fullHistory, context);
      res.json({ reply });
    } catch (err) {
      console.error("auditChatReply failed", err);
      throw new HttpError(502, "No se pudo generar una respuesta, intenta de nuevo.", "BEDROCK_CALL_FAILED");
    }
  })
);

router.get(
  "/ai-usage",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (_req, res) => {
    res.json(await getAiUsageOverview());
  })
);

// Límite propio, más bajo que bedrockAdminLimiter: cada llamada acá cuesta
// dinero real por imagen (~$0.14), no una fracción de centavo como las
// llamadas de texto — un loop por error acá sale mucho más caro.
const imageGenLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req.userId as string) ?? "anonymous",
});

const imageGenSchema = z.object({
  // 2000 se quedaba corto para un prompt estructurado tipo JSON (resolución,
  // iluminación, encuadre, etc.) — confirmado en vivo que un prompt real de
  // ese estilo lo supera y Zod lo rechazaba con 400 antes de llegar a
  // Bedrock. 8000 deja margen amplio bajo el límite real de la API de
  // Stability (10000 caracteres).
  prompt: z.string().trim().min(3).max(8000),
  negativePrompt: z.string().trim().max(8000).optional(),
  aspectRatio: z.enum(IMAGE_ASPECT_RATIOS).default("1:1"),
  // Rango exacto de la API de Stability.
  seed: z.number().int().min(0).max(4294967295).optional(),
  // Por defecto true: el caso común es pegar una ficha estructurada, y mandarla
  // cruda al modelo es justamente lo que produce imágenes sin relación con lo
  // pedido. Se puede apagar para mandar el texto exactamente como se escribió.
  autoOptimize: z.boolean().default(true),
});

router.post(
  "/image-gen",
  requireAuth,
  requireRole("DEV"),
  imageGenLimiter,
  asyncHandler(async (req, res) => {
    if (!imageGenEnabled) {
      throw new HttpError(503, "El generador de imágenes no está configurado en este entorno.", "IMAGE_GEN_DISABLED");
    }
    const { prompt, negativePrompt, aspectRatio, seed, autoOptimize } = imageGenSchema.parse(req.body);

    // Stable Image Ultra lee el prompt como texto literal: un JSON pegado tal
    // cual gasta la ventana de CLIP (77 tokens) en sintaxis y el modelo termina
    // fusionando sujetos. Convertirlo acá —y no solo cuando el dev aprieta
    // "Optimizar"— es lo que evita que el camino roto siga siendo el
    // predeterminado. Si la conversión falla, se sigue con el texto original en
    // vez de tumbar la petición.
    let finalPrompt = prompt;
    let finalNegativePrompt = negativePrompt;
    let wasAutoOptimized = false;

    if (autoOptimize && bedrockEnabled && looksStructured(prompt)) {
      const optimized = await optimizeImagePrompt(prompt);
      if (optimized) {
        finalPrompt = optimized.prompt;
        // Un negative prompt escrito a mano gana sobre el deducido: si el dev
        // lo llenó explícitamente, no se le pisa.
        finalNegativePrompt = negativePrompt || optimized.negativePrompt || undefined;
        wasAutoOptimized = true;
      }
    }

    const result = await generateImage(finalPrompt, aspectRatio, {
      negativePrompt: finalNegativePrompt,
      seed,
    });
    if (!result.ok) {
      // El filtro de contenido no es un fallo del sistema: el prompt es
      // recuperable reescribiéndolo, así que se dice explícitamente en vez de
      // mandar el mismo "intenta de nuevo" que un error real de red.
      if (result.reason === "filtered") {
        throw new HttpError(
          422,
          "Stability rechazó el prompt por su filtro de contenido. Suele pasar con descripciones corporales explícitas — reescríbelas en términos de ropa y encuadre.",
          "IMAGE_GEN_FILTERED"
        );
      }
      throw new HttpError(502, "No se pudo generar la imagen, intenta de nuevo.", "IMAGE_GEN_FAILED");
    }

    // Se devuelve el prompt REALMENTE enviado: sin esto, una conversión
    // automática es una caja negra y el dev no puede entender por qué salió lo
    // que salió ni iterar sobre el texto que de verdad vio el modelo.
    res.json({
      image: `data:image/png;base64,${result.image}`,
      seed: result.seed,
      usedPrompt: finalPrompt,
      usedNegativePrompt: finalNegativePrompt ?? null,
      autoOptimized: wasAutoOptimized,
    });
  })
);

router.post(
  "/image-gen/optimize-prompt",
  requireAuth,
  requireRole("DEV"),
  bedrockAdminLimiter,
  asyncHandler(async (req, res) => {
    if (!bedrockEnabled) {
      throw new HttpError(503, "El asistente de IA no está configurado en este entorno.", "BEDROCK_DISABLED");
    }
    const { description } = z.object({ description: z.string().trim().min(3).max(8000) }).parse(req.body);

    const optimized = await optimizeImagePrompt(description);
    if (!optimized) {
      throw new HttpError(502, "No se pudo optimizar el prompt, intenta de nuevo.", "PROMPT_OPTIMIZE_FAILED");
    }

    res.json(optimized);
  })
);

router.get(
  "/banned-words",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (_req, res) => {
    const bannedWords = await prisma.bannedWord.findMany({ orderBy: { term: "asc" } });
    res.json(bannedWords);
  })
);

router.post(
  "/banned-words",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const { term } = z.object({ term: z.string().trim().min(1).max(50) }).parse(req.body);
    const existing = await prisma.bannedWord.findUnique({ where: { term } });
    if (existing) throw new HttpError(409, "Term already banned");
    const bannedWord = await prisma.bannedWord.create({ data: { term } });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.BANNED_WORD_CREATE,
      targetType: "BannedWord",
      targetId: bannedWord.id,
      targetLabel: bannedWord.term,
    });
    res.status(201).json(bannedWord);
  })
);

router.delete(
  "/banned-words/:id",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const deleted = await prisma.bannedWord.delete({ where: { id: req.params.id } });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.BANNED_WORD_DELETE,
      targetType: "BannedWord",
      targetId: deleted.id,
      targetLabel: deleted.term,
    });
    res.status(204).send();
  })
);

const EVENTS_LIST_CAP = 500;

// Igual que el listado de NPCs: visible para ADMIN+DEV, mutación DEV-only —
// crear/editar un evento es contenido, pero se mantiene el mismo split de
// privilegios que ya usa el resto del panel para no introducir una excepción.
router.get(
  "/events",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (_req, res) => {
    const events = await prisma.event.findMany({ orderBy: { startsAt: "desc" }, take: EVENTS_LIST_CAP });
    res.json(events);
  })
);

router.post(
  "/events",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const input = eventInputSchema.parse(req.body);
    const event = await prisma.event.create({ data: { ...input, createdByUserId: req.userId as string } });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.EVENT_CREATE,
      targetType: "Event",
      targetId: event.id,
      targetLabel: event.title,
    });
    res.status(201).json(event);
  })
);

router.put(
  "/events/:id",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const existing = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new HttpError(404, "Evento no encontrado");
    const input = eventInputSchema.parse(req.body);
    const event = await prisma.event.update({ where: { id: existing.id }, data: input });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.EVENT_UPDATE,
      targetType: "Event",
      targetId: existing.id,
      targetLabel: input.title,
      metadata: { before: existing, after: input },
    });
    res.json(event);
  })
);

router.delete(
  "/events/:id",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const deleted = await prisma.event.delete({ where: { id: req.params.id } });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.EVENT_DELETE,
      targetType: "Event",
      targetId: deleted.id,
      targetLabel: deleted.title,
    });
    res.status(204).send();
  })
);

// ---------------------------------------------------------------------------
// Cuentas de equipo (DEV/ADMIN) — a propósito DEV-only en las cuatro rutas:
// quien administra el panel interno no debería poder crear ni degradar
// cuentas con más (o los mismos) permisos que los suyos. Un ADMIN ve esta
// sección directamente desaparecida del menú (ver AdminShell.tsx), no
// deshabilitada.
// ---------------------------------------------------------------------------

const INVITE_EXPIRES_MS = 7 * 24 * 60 * 60 * 1000;

router.get(
  "/staff",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (_req, res) => {
    const [staff, invites] = await Promise.all([
      prisma.user.findMany({
        where: { role: { in: ["ADMIN", "DEV"] } },
        select: {
          id: true,
          email: true,
          role: true,
          createdAt: true,
          twoFactorEnabledAt: true,
          profile: { select: { name: true } },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.staffInvite.findMany({
        where: { status: "PENDING" },
        select: { id: true, email: true, role: true, createdAt: true, expiresAt: true },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    res.json({
      staff: staff.map((s) => ({
        id: s.id,
        email: s.email,
        name: s.profile?.name ?? null,
        role: s.role,
        createdAt: s.createdAt,
        twoFactorEnabled: Boolean(s.twoFactorEnabledAt),
      })),
      invites,
    });
  })
);

router.post(
  "/staff/invite",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const { email, role } = staffInviteRequestSchema.parse(req.body);

    const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true, role: true } });

    // Ya tiene cuenta: no hace falta invitar a nadie a "aceptar" algo cuando
    // ya puede iniciar sesión — se sube el rol directo y se avisa por correo.
    if (existingUser) {
      await prisma.user.update({ where: { id: existingUser.id }, data: { role } });
      void recordAuditLog({
        actorId: req.userId as string,
        actorRole: req.userRole as Role,
        action: AUDIT_ACTIONS.STAFF_ROLE_CHANGE,
        targetType: "User",
        targetId: existingUser.id,
        targetLabel: email,
        metadata: { before: existingUser.role, after: role, via: "invite" },
      });
      const emailResult = await sendStaffRoleChangedEmail(email, role).catch((err) => {
        console.error("sendStaffRoleChangedEmail failed", err);
        return { sent: false };
      });
      return res.json({ type: "role_updated", email, role, emailSent: emailResult.sent });
    }

    const token = crypto.randomBytes(32).toString("base64url");
    await prisma.staffInvite.upsert({
      where: { email },
      create: {
        email,
        role,
        token,
        status: "PENDING",
        invitedById: req.userId as string,
        expiresAt: new Date(Date.now() + INVITE_EXPIRES_MS),
      },
      // Reinvitar (después de una revocada, o solo para renovar el link) pisa
      // el token y la fecha de vencimiento — nunca dos invitaciones vivas
      // para el mismo correo a la vez.
      update: {
        role,
        token,
        status: "PENDING",
        invitedById: req.userId as string,
        expiresAt: new Date(Date.now() + INVITE_EXPIRES_MS),
        acceptedAt: null,
      },
    });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.STAFF_INVITE,
      targetType: "StaffInvite",
      targetId: email,
      targetLabel: email,
      metadata: { role },
    });

    const inviteUrl = `${env.FRONTEND_URL}/staff-invite/${token}`;
    const emailResult = await sendStaffInviteEmail(email, role, inviteUrl).catch((err) => {
      console.error("sendStaffInviteEmail failed", err);
      return { sent: false };
    });

    return res.json({ type: "invited", email, role, emailSent: emailResult.sent });
  })
);

router.delete(
  "/staff/invites/:id",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    const existing = await prisma.staffInvite.findUnique({ where: { id: req.params.id }, select: { id: true, email: true } });
    if (!existing) throw new HttpError(404, "Invitación no encontrada");
    await prisma.staffInvite.delete({ where: { id: existing.id } });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.STAFF_INVITE_REVOKE,
      targetType: "StaffInvite",
      targetId: existing.id,
      targetLabel: existing.email,
    });
    res.status(204).send();
  })
);

router.patch(
  "/staff/:userId/role",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    if (req.params.userId === req.userId) {
      throw new HttpError(400, "No puedes cambiar tu propio rol desde acá.");
    }

    const { role } = staffRoleChangeSchema.parse(req.body);
    const target = await prisma.user.findUnique({ where: { id: req.params.userId }, select: { id: true, email: true, role: true } });
    if (!target) throw new HttpError(404, "Cuenta no encontrada");

    const currentDevCount = await prisma.user.count({ where: { role: "DEV" } });
    if (wouldRemoveLastDev({ currentDevCount, targetIsDev: target.role === "DEV", targetStaysDevAfter: role === "DEV" })) {
      throw new HttpError(400, "No puedes quitarle DEV a la última cuenta DEV que queda.");
    }

    await prisma.user.update({ where: { id: target.id }, data: { role } });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.STAFF_ROLE_CHANGE,
      targetType: "User",
      targetId: target.id,
      targetLabel: target.email,
      metadata: { before: target.role, after: role },
    });

    // Solo se avisa por correo si sigue siendo staff — bajar a alguien a
    // USER es más una acción de "quitar acceso" que algo que amerite un
    // correo de bienvenida a un rol nuevo.
    let emailSent = false;
    if (role === "ADMIN" || role === "DEV") {
      const result = await sendStaffRoleChangedEmail(target.email, role).catch((err) => {
        console.error("sendStaffRoleChangedEmail failed", err);
        return { sent: false };
      });
      emailSent = result.sent;
    }

    res.json({ id: target.id, role, emailSent });
  })
);

router.delete(
  "/staff/:userId",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    if (req.params.userId === req.userId) {
      throw new HttpError(400, "No puedes eliminar tu propia cuenta desde acá.");
    }

    const target = await prisma.user.findUnique({ where: { id: req.params.userId }, select: { id: true, email: true, role: true } });
    if (!target) throw new HttpError(404, "Cuenta no encontrada");

    const currentDevCount = await prisma.user.count({ where: { role: "DEV" } });
    if (wouldRemoveLastDev({ currentDevCount, targetIsDev: target.role === "DEV", targetStaysDevAfter: false })) {
      throw new HttpError(400, "No puedes eliminar a la última cuenta DEV que queda.");
    }

    await prisma.user.delete({ where: { id: target.id } });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.STAFF_REMOVE,
      targetType: "User",
      targetId: target.id,
      targetLabel: target.email,
      metadata: { role: target.role },
    });
    res.status(204).send();
  })
);

// ---------------------------------------------------------------------------
// 2FA de staff (autoservicio, cuenta propia) — ver /auth/staff-login/2fa en
// auth.router.ts para el lado del login. Todas requieren ADMIN o DEV (no solo
// DEV): cualquiera con acceso al panel debe poder proteger su propia cuenta.
// ---------------------------------------------------------------------------

const BCRYPT_SALT_ROUNDS = 12;
const BACKUP_CODE_COUNT = 10;

function generateBackupCodes(): string[] {
  return Array.from({ length: BACKUP_CODE_COUNT }, () => crypto.randomBytes(5).toString("hex"));
}

router.get(
  "/2fa/status",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.userId as string },
      select: { twoFactorEnabledAt: true, twoFactorBackupCodes: true },
    });
    if (!user) throw new HttpError(404, "Cuenta no encontrada");
    res.json({
      enabled: Boolean(user.twoFactorEnabledAt),
      backupCodesRemaining: user.twoFactorBackupCodes.length,
    });
  })
);

router.post(
  "/2fa/setup",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    if (!twoFactorConfigured) {
      throw new HttpError(501, "2FA no está configurado en este entorno");
    }

    const user = await prisma.user.findUnique({
      where: { id: req.userId as string },
      select: { email: true, twoFactorEnabledAt: true, twoFactorSecret: true },
    });
    if (!user) throw new HttpError(404, "Cuenta no encontrada");
    if (user.twoFactorEnabledAt) {
      throw new HttpError(409, "2FA ya está activado. Desactívalo primero para reconfigurarlo.");
    }

    // Idempotente mientras no se confirme: un doble clic (o reabrir la
    // pantalla de activación) no debe rotar el secreto por debajo de alguien
    // que ya escaneó el QR anterior.
    const secret = user.twoFactorSecret ? decryptTwoFactorSecret(user.twoFactorSecret) : authenticator.generateSecret();
    if (!user.twoFactorSecret) {
      await prisma.user.update({
        where: { id: req.userId as string },
        data: { twoFactorSecret: encryptTwoFactorSecret(secret) },
      });
    }

    const otpauthUrl = authenticator.keyuri(user.email, "Latin Love", secret);
    const qrCodeDataUrl = await qrcode.toDataURL(otpauthUrl);
    res.json({ secret, qrCodeDataUrl });
  })
);

router.post(
  "/2fa/confirm",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const { code } = twoFactorConfirmSchema.parse(req.body);

    const user = await prisma.user.findUnique({
      where: { id: req.userId as string },
      select: { twoFactorEnabledAt: true, twoFactorSecret: true },
    });
    if (!user || !user.twoFactorSecret) throw new HttpError(400, "Primero llama a /2fa/setup");
    if (user.twoFactorEnabledAt) throw new HttpError(409, "2FA ya está activado");

    const secret = decryptTwoFactorSecret(user.twoFactorSecret);
    if (!authenticator.verify({ token: code, secret })) {
      throw new HttpError(400, "Código inválido");
    }

    const backupCodes = generateBackupCodes();
    const backupCodeHashes = await Promise.all(
      backupCodes.map((backupCode) => bcrypt.hash(backupCode, BCRYPT_SALT_ROUNDS))
    );

    // Compare-and-swap real, no un update ciego: si dos confirmaciones
    // concurrentes llegaran acá (doble clic, retry del cliente), la segunda
    // debe fallar en vez de generar OTRO set de códigos de respaldo que
    // pisaría el primero silenciosamente — los códigos que se muestran en
    // pantalla siempre deben ser exactamente los que quedaron guardados.
    const { count } = await prisma.user.updateMany({
      where: { id: req.userId as string, twoFactorEnabledAt: null },
      data: { twoFactorEnabledAt: new Date(), twoFactorBackupCodes: backupCodeHashes },
    });
    if (count === 0) {
      throw new HttpError(409, "2FA ya estaba activado");
    }

    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.STAFF_2FA_ENABLE,
      targetType: "User",
      targetId: req.userId as string,
    });

    res.json({ backupCodes });
  })
);

// Reautentica (contraseña + código) antes de mostrar códigos de respaldo
// nuevos o de apagar la protección — una sesión robada no debe poder hacer
// ninguna de las dos cosas en silencio. Reusado por /2fa/disable y
// /2fa/backup-codes/regenerate.
async function reauthenticateForTwoFactor(
  userId: string,
  password: string,
  code: string
): Promise<{ passwordHash: string; twoFactorSecret: string; twoFactorBackupCodes: string[] }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true, twoFactorEnabledAt: true, twoFactorSecret: true, twoFactorBackupCodes: true },
  });
  if (!user || !user.twoFactorEnabledAt || !user.twoFactorSecret || !user.passwordHash) {
    throw new HttpError(400, "2FA no está activado en esta cuenta");
  }
  if (!(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(401, "Contraseña incorrecta");
  }

  const secret = decryptTwoFactorSecret(user.twoFactorSecret);
  const validTotp = authenticator.verify({ token: code, secret });
  if (!validTotp) {
    const matchedIndex = (
      await Promise.all(user.twoFactorBackupCodes.map((hash) => bcrypt.compare(code, hash)))
    ).indexOf(true);
    if (matchedIndex === -1) throw new HttpError(401, "Código inválido");
  }

  return {
    passwordHash: user.passwordHash,
    twoFactorSecret: user.twoFactorSecret,
    twoFactorBackupCodes: user.twoFactorBackupCodes,
  };
}

router.post(
  "/2fa/disable",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const { password, code } = twoFactorReauthSchema.parse(req.body);
    await reauthenticateForTwoFactor(req.userId as string, password, code);

    await prisma.user.update({
      where: { id: req.userId as string },
      data: { twoFactorSecret: null, twoFactorEnabledAt: null, twoFactorBackupCodes: [] },
    });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.STAFF_2FA_DISABLE,
      targetType: "User",
      targetId: req.userId as string,
    });
    res.status(204).send();
  })
);

router.post(
  "/2fa/backup-codes/regenerate",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const { password, code } = twoFactorReauthSchema.parse(req.body);
    await reauthenticateForTwoFactor(req.userId as string, password, code);

    const backupCodes = generateBackupCodes();
    const backupCodeHashes = await Promise.all(
      backupCodes.map((backupCode) => bcrypt.hash(backupCode, BCRYPT_SALT_ROUNDS))
    );
    await prisma.user.update({
      where: { id: req.userId as string },
      data: { twoFactorBackupCodes: backupCodeHashes },
    });
    res.json({ backupCodes });
  })
);

// DEV-only, mismo patrón self-target-bloqueado que las demás rutas de
// staff arriba — ruta de recuperación cuando alguien pierde su segundo
// factor (teléfono perdido/roto y sin códigos de respaldo a mano).
router.post(
  "/staff/:userId/reset-2fa",
  requireAuth,
  requireRole("DEV"),
  asyncHandler(async (req, res) => {
    if (req.params.userId === req.userId) {
      throw new HttpError(400, "No puedes restablecer tu propio 2FA desde acá — usa /2fa/disable.");
    }
    const target = await prisma.user.findUnique({ where: { id: req.params.userId }, select: { id: true, email: true } });
    if (!target) throw new HttpError(404, "Cuenta no encontrada");

    await prisma.user.update({
      where: { id: target.id },
      data: { twoFactorSecret: null, twoFactorEnabledAt: null, twoFactorBackupCodes: [], twoFactorFailedAttempts: 0, twoFactorLockedUntil: null },
    });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.STAFF_2FA_RESET,
      targetType: "User",
      targetId: target.id,
      targetLabel: target.email,
    });
    res.status(204).send();
  })
);

export default router;
