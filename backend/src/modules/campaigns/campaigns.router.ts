import { Router } from "express";
import rateLimit from "express-rate-limit";
import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";
import { HttpError } from "../../middleware/errorHandler";
import { bedrockEnabled, twilioEnabled, env } from "../../config/env";
import { generateCampaignEmail } from "../../lib/bedrock";
import { sendCampaignEmail } from "../../lib/mailer";
import { sendWhatsappTemplate } from "../../lib/twilio";
import { campaignEmail } from "../../lib/emailTemplates";
import { signUnsubscribeToken } from "../../lib/unsubscribeToken";
import {
  emailTemplateInputSchema,
  campaignEmailGenerateRequestSchema,
  createCampaignSchema,
  audienceCountRequestSchema,
} from "./campaigns.schemas";
import { recordAuditLog, AUDIT_ACTIONS } from "../../lib/auditLog";
import { resolveAudienceUserIds, countAudience, type AudienceFilter } from "../../lib/campaignAudience";
import type { Role } from "@prisma/client";

const router = Router();

// Mismo patrón que bedrockAdminLimiter en admin.router.ts — por usuario, no
// por IP, porque cada llamada es dinero real.
const campaignBedrockLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req.userId as string) ?? "anonymous",
});

interface EmailContent {
  heading: string;
  bodyParagraphs: string[];
  ctaLabel?: string;
  ctaUrl?: string;
}

interface WhatsappContent {
  templateSid: string;
  variables: Record<string, string>;
}

router.get(
  "/templates",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (_req, res) => {
    const templates = await prisma.emailTemplate.findMany({ orderBy: { createdAt: "desc" } });
    res.json(templates);
  })
);

router.post(
  "/templates",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const input = emailTemplateInputSchema.parse(req.body);
    const template = await prisma.emailTemplate.create({ data: input });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.TEMPLATE_CREATE,
      targetType: "EmailTemplate",
      targetId: template.id,
      targetLabel: template.name,
    });
    res.status(201).json(template);
  })
);

router.put(
  "/templates/:id",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const existing = await prisma.emailTemplate.findUnique({ where: { id: req.params.id }, select: { id: true, name: true } });
    if (!existing) throw new HttpError(404, "Template not found");
    const input = emailTemplateInputSchema.parse(req.body);
    const template = await prisma.emailTemplate.update({ where: { id: existing.id }, data: input });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.TEMPLATE_UPDATE,
      targetType: "EmailTemplate",
      targetId: existing.id,
      targetLabel: input.name,
      metadata: { before: existing.name, after: input.name },
    });
    res.json(template);
  })
);

router.delete(
  "/templates/:id",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const deleted = await prisma.emailTemplate.delete({ where: { id: req.params.id } });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.TEMPLATE_DELETE,
      targetType: "EmailTemplate",
      targetId: deleted.id,
      targetLabel: deleted.name,
    });
    res.status(204).send();
  })
);

// No guarda nada — devuelve el borrador para que el dev lo revise/edite en el
// formulario de creación; si quiere reusarlo, lo guarda explícitamente con
// POST /templates (isAiGenerated: true).
router.post(
  "/templates/generate",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  campaignBedrockLimiter,
  asyncHandler(async (req, res) => {
    if (!bedrockEnabled) {
      throw new HttpError(503, "El asistente de IA no está configurado en este entorno.", "BEDROCK_DISABLED");
    }
    const { description, category } = campaignEmailGenerateRequestSchema.parse(req.body);
    const result = await generateCampaignEmail(description, category);
    if (!result) throw new HttpError(502, "No se pudo generar el correo, intenta de nuevo.", "BEDROCK_CALL_FAILED");
    res.json(result);
  })
);

// Sin campaña todavía — para que el formulario de creación muestre "≈N
// personas" mientras el admin todavía está ajustando los filtros.
router.post(
  "/audience/count",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const { channel, audience } = audienceCountRequestSchema.parse(req.body);
    const count = await countAudience(channel, audience);
    res.json({ count });
  })
);

router.get(
  "/",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (_req, res) => {
    const campaigns = await prisma.campaign.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
    const counts = await prisma.campaignRecipient.groupBy({
      by: ["campaignId", "status"],
      where: { campaignId: { in: campaigns.map((c) => c.id) } },
      _count: { _all: true },
    });
    const countsByCampaign = new Map<string, Record<string, number>>();
    for (const row of counts) {
      const bucket = countsByCampaign.get(row.campaignId) ?? {};
      bucket[row.status] = row._count._all;
      countsByCampaign.set(row.campaignId, bucket);
    }
    res.json(campaigns.map((c) => ({ ...c, recipientCounts: countsByCampaign.get(c.id) ?? {} })));
  })
);

router.post(
  "/",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const input = createCampaignSchema.parse(req.body);

    let subject: string | undefined;
    let content: EmailContent | WhatsappContent;

    if (input.channel === "EMAIL") {
      if (input.templateId) {
        const template = await prisma.emailTemplate.findUnique({ where: { id: input.templateId } });
        if (!template) throw new HttpError(404, "Template not found");
        subject = template.subject;
        content = {
          heading: template.heading,
          bodyParagraphs: template.bodyParagraphs,
          ctaLabel: template.ctaLabel ?? undefined,
          ctaUrl: template.ctaUrl ?? undefined,
        };
      } else {
        if (!input.subject || !input.heading || !input.bodyParagraphs?.length) {
          throw new HttpError(400, "subject, heading y bodyParagraphs son obligatorios sin un templateId");
        }
        subject = input.subject;
        content = { heading: input.heading, bodyParagraphs: input.bodyParagraphs, ctaLabel: input.ctaLabel, ctaUrl: input.ctaUrl };
      }
    } else {
      if (!input.whatsappTemplateSid) throw new HttpError(400, "whatsappTemplateSid es obligatorio para campañas de WhatsApp");
      content = { templateSid: input.whatsappTemplateSid, variables: input.whatsappVariables ?? {} };
    }

    const campaign = await prisma.campaign.create({
      data: {
        name: input.name,
        channel: input.channel,
        subject,
        content: content as unknown as Prisma.InputJsonValue,
        audience: input.audience ? (input.audience as unknown as Prisma.InputJsonValue) : undefined,
        sendRatePerMinute: input.sendRatePerMinute,
        createdByUserId: req.userId as string,
      },
    });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.CAMPAIGN_CREATE,
      targetType: "Campaign",
      targetId: campaign.id,
      targetLabel: campaign.name,
      metadata: { channel: campaign.channel, audience: input.audience ?? "all" },
    });
    res.status(201).json(campaign);
  })
);

router.get(
  "/:id",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const campaign = await prisma.campaign.findUnique({ where: { id: req.params.id } });
    if (!campaign) throw new HttpError(404, "Campaign not found");
    const counts = await prisma.campaignRecipient.groupBy({
      by: ["status"],
      where: { campaignId: campaign.id },
      _count: { _all: true },
    });
    const recipientCounts = Object.fromEntries(counts.map((c) => [c.status, c._count._all]));
    res.json({ ...campaign, recipientCounts });
  })
);

// La audiencia se toma como foto acá, no al crear la campaña — así un
// borrador que llevaba tiempo sin enviarse no le manda nada a alguien que se
// desuscribió o fue suspendido después de crearla, y un doble clic en
// "iniciar" no duplica destinatarios (createMany + skipDuplicates, cubierto
// además por el @@unique en CampaignRecipient).
router.post(
  "/:id/start",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const campaign = await prisma.campaign.findUnique({ where: { id: req.params.id } });
    if (!campaign) throw new HttpError(404, "Campaign not found");
    if (campaign.status !== "DRAFT") throw new HttpError(400, "Solo se puede iniciar una campaña en borrador");
    if (campaign.channel === "WHATSAPP" && !twilioEnabled) {
      throw new HttpError(503, "Twilio no está configurado en este entorno.", "TWILIO_DISABLED");
    }

    const eligibleUserIds = await resolveAudienceUserIds(campaign.channel, campaign.audience as AudienceFilter | null);
    if (eligibleUserIds.length === 0) {
      throw new HttpError(400, "No hay destinatarios elegibles para esta campaña todavía.");
    }

    await prisma.$transaction([
      prisma.campaignRecipient.createMany({
        data: eligibleUserIds.map((id) => ({ campaignId: campaign.id, userId: id })),
        skipDuplicates: true,
      }),
      prisma.campaign.update({ where: { id: campaign.id }, data: { status: "SENDING", startedAt: new Date() } }),
    ]);
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.CAMPAIGN_START,
      targetType: "Campaign",
      targetId: campaign.id,
      targetLabel: campaign.name,
      metadata: { recipientCount: eligibleUserIds.length },
    });

    res.status(204).send();
  })
);

router.post(
  "/:id/cancel",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const campaign = await prisma.campaign.findUnique({ where: { id: req.params.id }, select: { id: true, name: true, status: true } });
    if (!campaign) throw new HttpError(404, "Campaign not found");
    if (campaign.status !== "SENDING") throw new HttpError(400, "Solo se puede cancelar una campaña en envío");
    await prisma.campaign.update({ where: { id: campaign.id }, data: { status: "CANCELED" } });
    void recordAuditLog({
      actorId: req.userId as string,
      actorRole: req.userRole as Role,
      action: AUDIT_ACTIONS.CAMPAIGN_CANCEL,
      targetType: "Campaign",
      targetId: campaign.id,
      targetLabel: campaign.name,
    });
    res.status(204).send();
  })
);

router.post(
  "/:id/preview",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const campaign = await prisma.campaign.findUnique({ where: { id: req.params.id } });
    if (!campaign) throw new HttpError(404, "Campaign not found");

    if (campaign.channel === "EMAIL") {
      const content = campaign.content as unknown as EmailContent;
      res.json({ channel: "EMAIL", html: campaignEmail({ ...content, unsubscribeUrl: "#" }) });
    } else {
      const content = campaign.content as unknown as WhatsappContent;
      res.json({ channel: "WHATSAPP", templateSid: content.templateSid, variables: content.variables });
    }
  })
);

router.post(
  "/:id/send-test",
  requireAuth,
  requireRole("ADMIN", "DEV"),
  asyncHandler(async (req, res) => {
    const campaign = await prisma.campaign.findUnique({ where: { id: req.params.id } });
    if (!campaign) throw new HttpError(404, "Campaign not found");
    const me = await prisma.user.findUnique({ where: { id: req.userId as string }, select: { email: true, phone: true } });
    if (!me) throw new HttpError(404, "User not found");

    if (campaign.channel === "EMAIL") {
      const content = campaign.content as unknown as EmailContent;
      const unsubscribeUrl = `${env.BACKEND_URL}/unsubscribe?userId=${req.userId}&token=${signUnsubscribeToken(req.userId as string)}`;
      await sendCampaignEmail({
        to: me.email,
        subject: campaign.subject ?? "",
        html: campaignEmail({ ...content, unsubscribeUrl }),
        unsubscribeUrl,
      });
    } else {
      if (!twilioEnabled) throw new HttpError(503, "Twilio no está configurado en este entorno.", "TWILIO_DISABLED");
      if (!me.phone) throw new HttpError(400, "Tu cuenta no tiene un teléfono guardado para la prueba.");
      const content = campaign.content as unknown as WhatsappContent;
      await sendWhatsappTemplate({ toPhone: me.phone, templateSid: content.templateSid, variables: content.variables });
    }
    res.status(204).send();
  })
);

export default router;
