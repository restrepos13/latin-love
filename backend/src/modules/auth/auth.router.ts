import { Response, Router } from "express";
import bcrypt from "bcrypt";
import passport from "passport";
import rateLimit from "express-rate-limit";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { HttpError } from "../../middleware/errorHandler";
import { sendPasswordResetEmail, sendVerificationEmail } from "../../lib/mailer";
import { generateOtpCode } from "../../lib/otp";
import {
  REFRESH_COOKIE_MAX_AGE_MS,
  REFRESH_COOKIE_NAME,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../../lib/jwt";
import { cookieSecure, env, googleOAuthEnabled } from "../../config/env";
import {
  loginSchema,
  registerSchema,
  requestPasswordResetSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyOtpSchema,
} from "./auth.schemas";
import { requireAuth } from "../../middleware/requireAuth";
import "./google.strategy";

const BCRYPT_SALT_ROUNDS = 12;
const OTP_TTL_MS = 15 * 60 * 1000;

async function issueVerificationEmail(userId: string, email: string) {
  const emailVerificationCode = generateOtpCode();
  const emailVerificationExpiresAt = new Date(Date.now() + OTP_TTL_MS);
  await prisma.user.update({
    where: { id: userId },
    data: { emailVerificationCode, emailVerificationExpiresAt },
  });
  return sendVerificationEmail(email, emailVerificationCode);
}

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

const router = Router();

function setRefreshCookie(res: Response, token: string) {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: cookieSecure,
    sameSite: "strict",
    maxAge: REFRESH_COOKIE_MAX_AGE_MS,
  });
}

router.post(
  "/register",
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email, password } = registerSchema.parse(req.body);

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw new HttpError(409, "Email already registered");

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    const user = await prisma.user.create({
      data: { email, passwordHash, emailVerified: false },
    });

    const result = await issueVerificationEmail(user.id, user.email);

    res.status(201).json({
      id: user.id,
      email: user.email,
      devVerificationCode: result.sent ? undefined : result.devCode,
    });
  })
);

router.post(
  "/login",
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user?.passwordHash) throw new HttpError(401, "Invalid credentials");

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) throw new HttpError(401, "Invalid credentials");

    if (!user.emailVerified) {
      throw new HttpError(403, "Email not verified", "EMAIL_NOT_VERIFIED");
    }
    if (user.suspendedAt) throw new HttpError(403, "Account suspended");

    const accessToken = signAccessToken(user.id, user.role);
    const refreshToken = signRefreshToken(user.id);
    setRefreshCookie(res, refreshToken);

    res.json({ accessToken });
  })
);

router.post(
  "/refresh",
  asyncHandler(async (req, res) => {
    const token = req.cookies?.[REFRESH_COOKIE_NAME];
    if (!token) throw new HttpError(401, "Missing refresh token");

    let payload;
    try {
      payload = verifyRefreshToken(token);
    } catch {
      throw new HttpError(401, "Invalid or expired refresh token");
    }

    const user = await prisma.user.findUnique({ where: { id: payload.userId } });
    if (!user) throw new HttpError(401, "Invalid or expired refresh token");
    if (user.suspendedAt) throw new HttpError(403, "Account suspended");

    const accessToken = signAccessToken(user.id, user.role);
    res.json({ accessToken });
  })
);

router.post("/logout", (_req, res) => {
  res.clearCookie(REFRESH_COOKIE_NAME);
  res.status(204).send();
});

router.post(
  "/verify-otp",
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email, code } = verifyOtpSchema.parse(req.body);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.emailVerificationCode) {
      throw new HttpError(400, "Invalid or expired code");
    }
    if (user.emailVerificationCode !== code) {
      throw new HttpError(400, "Invalid or expired code");
    }
    if (!user.emailVerificationExpiresAt || user.emailVerificationExpiresAt < new Date()) {
      throw new HttpError(400, "Invalid or expired code");
    }
    if (user.suspendedAt) throw new HttpError(403, "Account suspended");

    await prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: true, emailVerificationCode: null, emailVerificationExpiresAt: null },
    });

    const accessToken = signAccessToken(user.id, user.role);
    const refreshToken = signRefreshToken(user.id);
    setRefreshCookie(res, refreshToken);

    res.json({ accessToken });
  })
);

router.post(
  "/resend-verification",
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email } = resendVerificationSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email } });

    let devVerificationCode: string | undefined;
    if (user && !user.emailVerified) {
      const result = await issueVerificationEmail(user.id, user.email);
      devVerificationCode = result.sent ? undefined : result.devCode;
    }

    res.status(200).json({
      message: "If the account exists, a verification code was sent.",
      devVerificationCode,
    });
  })
);

router.post(
  "/request-password-reset",
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email } = requestPasswordResetSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email } });

    let devResetCode: string | undefined;
    // Solo aplica a cuentas con contraseña propia — una cuenta que solo usa
    // Google no tiene passwordHash que resetear.
    if (user?.passwordHash) {
      const passwordResetCode = generateOtpCode();
      const passwordResetExpiresAt = new Date(Date.now() + OTP_TTL_MS);
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordResetCode, passwordResetExpiresAt },
      });
      const result = await sendPasswordResetEmail(user.email, passwordResetCode);
      devResetCode = result.sent ? undefined : result.devCode;
    }

    // Mismo mensaje siempre, exista o no la cuenta — evita enumeración de emails.
    res.status(200).json({
      message: "If the account exists, a reset code was sent.",
      devResetCode,
    });
  })
);

router.post(
  "/reset-password",
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email, code, password } = resetPasswordSchema.parse(req.body);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.passwordResetCode) throw new HttpError(400, "Invalid or expired code");
    if (user.passwordResetCode !== code) throw new HttpError(400, "Invalid or expired code");
    if (!user.passwordResetExpiresAt || user.passwordResetExpiresAt < new Date()) {
      throw new HttpError(400, "Invalid or expired code");
    }
    if (user.suspendedAt) throw new HttpError(403, "Account suspended");

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, passwordResetCode: null, passwordResetExpiresAt: null },
    });

    const accessToken = signAccessToken(user.id, user.role);
    const refreshToken = signRefreshToken(user.id);
    setRefreshCookie(res, refreshToken);

    res.json({ accessToken });
  })
);

router.post(
  "/accept-terms",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.update({
      where: { id: req.userId as string },
      data: { termsAcceptedAt: new Date() },
    });
    res.json({ termsAcceptedAt: user.termsAcceptedAt });
  })
);

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.userId as string } });
    if (!user) throw new HttpError(404, "User not found");
    res.json({
      id: user.id,
      email: user.email,
      role: user.role,
      termsAcceptedAt: user.termsAcceptedAt,
      createdAt: user.createdAt,
    });
  })
);

router.get("/google", (req, res, next) => {
  if (!googleOAuthEnabled) throw new HttpError(501, "Google OAuth is not configured");
  passport.authenticate("google", { scope: ["profile", "email"], session: false })(req, res, next);
});

router.get(
  "/google/callback",
  (req, res, next) => {
    if (!googleOAuthEnabled) throw new HttpError(501, "Google OAuth is not configured");
    passport.authenticate("google", {
      session: false,
      failureRedirect: `${env.FRONTEND_URL}/login?error=google`,
    })(req, res, next);
  },
  (req, res) => {
    const user = req.user as { id: string; role: "USER" | "ADMIN" | "DEV"; suspendedAt: Date | null };
    if (user.suspendedAt) {
      return res.redirect(`${env.FRONTEND_URL}/login?error=suspended`);
    }
    const accessToken = signAccessToken(user.id, user.role);
    const refreshToken = signRefreshToken(user.id);
    setRefreshCookie(res, refreshToken);
    const isNew = (req.authInfo as { isNew?: boolean } | undefined)?.isNew;
    const newParam = isNew ? "&isNew=true" : "";
    return res.redirect(`${env.FRONTEND_URL}/oauth-callback?token=${accessToken}${newParam}`);
  }
);

export default router;
