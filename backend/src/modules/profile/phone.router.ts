import { Router } from "express";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { HttpError } from "../../middleware/errorHandler";
import { generateOtpCode, otpCodeMatches } from "../../lib/otp";
import { sendSms } from "../../lib/twilio";
import { devCodesExposed } from "../../config/env";
import { getBooleanSetting } from "../../lib/settings";

const router = Router();

const OTP_TTL_MS = 15 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

// Mismo presupuesto por usuario para las dos rutas de este archivo — evita
// que alguien use este endpoint para mandar SMS ilimitados a un número ajeno
// (costo real por SMS, y es spam para quien lo recibe).
const phoneLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req.userId as string) ?? "anonymous",
});

const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{6,14}$/, "Usa el formato internacional, ej. +573001234567");

const requestOtpSchema = z.object({ phone: phoneSchema });

router.post(
  "/request-otp",
  requireAuth,
  phoneLimiter,
  asyncHandler(async (req, res) => {
    // Apagado por defecto hasta que Twilio esté configurado — sin esto, el
    // botón (si alguien lo alcanza a pesar de que el frontend lo esconda)
    // termina en el 503 "SMS_NOT_CONFIGURED" de más abajo, que es honesto pero
    // innecesario: mejor decir de una vez que la función no está disponible.
    if (!(await getBooleanSetting("phone_verification_enabled"))) {
      throw new HttpError(403, "La verificación de teléfono no está disponible por ahora.");
    }

    const { phone } = requestOtpSchema.parse(req.body);
    const userId = req.userId as string;

    const existingOwner = await prisma.user.findFirst({ where: { phone, NOT: { id: userId } } });
    if (existingOwner) throw new HttpError(409, "Ese número ya está en uso por otra cuenta.");

    const code = generateOtpCode();
    await prisma.user.update({
      where: { id: userId },
      data: {
        pendingPhone: phone,
        phoneVerificationCode: code,
        phoneVerificationExpiresAt: new Date(Date.now() + OTP_TTL_MS),
        phoneVerificationAttempts: 0,
      },
    });

    const result = await sendSms(phone, `Tu código de verificación de Latin-love.com es ${code}. Vence en 15 minutos.`);

    // Sin esta guarda, con Twilio apagado cualquier usuario autenticado leía el
    // código en la respuesta y "verificaba" un número que no es suyo — lo que
    // además envenena la audiencia de WhatsApp con teléfonos sin consentimiento.
    // Ver config/env.ts: exposición opt-in explícita, nunca deducida.
    if (!result.sent && !devCodesExposed) {
      throw new HttpError(
        503,
        "No se pudo enviar el SMS en este momento. Intenta más tarde.",
        "SMS_NOT_CONFIGURED"
      );
    }

    res.status(200).json({ devCode: result.sent || !devCodesExposed ? undefined : code });
  })
);

router.post(
  "/verify-otp",
  requireAuth,
  phoneLimiter,
  asyncHandler(async (req, res) => {
    const { code } = z.object({ code: z.string().min(1) }).parse(req.body);
    const userId = req.userId as string;

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.pendingPhone || !user.phoneVerificationCode) {
      throw new HttpError(400, "No hay una verificación de teléfono en curso.");
    }
    if (!otpCodeMatches(code, user.phoneVerificationCode)) {
      const attempts = user.phoneVerificationAttempts + 1;
      await prisma.user.update({
        where: { id: userId },
        data:
          attempts >= MAX_OTP_ATTEMPTS
            ? {
                pendingPhone: null,
                phoneVerificationCode: null,
                phoneVerificationExpiresAt: null,
                phoneVerificationAttempts: 0,
              }
            : { phoneVerificationAttempts: attempts },
      });
      throw new HttpError(400, "Invalid or expired code");
    }
    if (!user.phoneVerificationExpiresAt || user.phoneVerificationExpiresAt < new Date()) {
      throw new HttpError(400, "Invalid or expired code");
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        phone: user.pendingPhone,
        pendingPhone: null,
        phoneVerificationCode: null,
        phoneVerificationExpiresAt: null,
        phoneVerificationAttempts: 0,
      },
    });

    res.json({ phone: updated.phone });
  })
);

export default router;
