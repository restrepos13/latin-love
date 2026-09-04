import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { env } from "../../config/env";
import { transactionalEmailLayout } from "../../lib/emailTemplates";
import { sendStaffBroadcastEmail } from "../../lib/mailer";

const router = Router();

// Sin login (quien reclama ya no puede entrar) — el único freno contra abuso
// es este límite por IP, igual criterio que el resto de auth.router.ts.
const claimLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5, standardHeaders: true, legacyHeaders: false });

const createClaimSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(180),
  message: z.string().trim().min(1).max(400),
});

router.post(
  "/account-claims",
  claimLimiter,
  asyncHandler(async (req, res) => {
    const input = createClaimSchema.parse(req.body);

    // Best-effort: la persona no tiene sesión, así que la única forma de
    // ligar la reclamación a una cuenta real es por correo — solo cuenta si
    // esa cuenta sigue con pendingDeletionAt activo (si ya se borró de
    // verdad, o nunca estuvo marcada para borrado, queda sin ligar y el
    // equipo la revisa a mano).
    const matchedUser = await prisma.user.findFirst({
      where: { email: input.email, pendingDeletionAt: { not: null } },
      select: { id: true },
    });

    await prisma.accountClaim.create({
      data: { ...input, userId: matchedUser?.id },
    });

    await notifyStaffOfNewClaim(input.name, input.email, input.message).catch((err) => {
      console.error("notifyStaffOfNewClaim failed", err);
    });

    res.status(201).json({ received: true });
  })
);

async function notifyStaffOfNewClaim(name: string, email: string, message: string): Promise<void> {
  const staff = await prisma.user.findMany({
    where: { role: { in: ["ADMIN", "DEV"] } },
    select: { email: true },
  });
  if (staff.length === 0) return;

  const html = transactionalEmailLayout({
    heading: "Nueva reclamación de cuenta",
    body: `<strong>${name}</strong> (${email}) reclamó su cuenta eliminada:<br><br>"${message}"`,
    ctaLabel: "Revisar en el panel",
    ctaUrl: `${env.FRONTEND_URL}/admin/account-claims`,
  });

  await sendStaffBroadcastEmail(staff.map((s) => s.email), "Nueva reclamación de cuenta", html);
}

export default router;
