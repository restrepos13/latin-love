import crypto from "crypto";
import { Response, Router } from "express";
import bcrypt from "bcrypt";
import passport from "passport";
import rateLimit from "express-rate-limit";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { HttpError } from "../../middleware/errorHandler";
import { sendVerificationEmail } from "../../lib/mailer";
import {
  REFRESH_COOKIE_MAX_AGE_MS,
  REFRESH_COOKIE_NAME,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../../lib/jwt";
import { cookieSecure, env, googleOAuthEnabled } from "../../config/env";
import { loginSchema, registerSchema, resendVerificationSchema } from "./auth.schemas";
import { requireAuth } from "../../middleware/requireAuth";
import "./google.strategy";

const BCRYPT_SALT_ROUNDS = 12;
const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

function generateVerificationToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

async function issueVerificationEmail(userId: string, email: string) {
  const emailVerificationToken = generateVerificationToken();
  const emailVerificationExpiresAt = new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS);
  await prisma.user.update({
    where: { id: userId },
    data: { emailVerificationToken, emailVerificationExpiresAt },
  });
  const verifyUrl = `${env.BACKEND_URL}/auth/verify-email?token=${emailVerificationToken}`;
  return sendVerificationEmail(email, verifyUrl);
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
      devVerificationUrl: result.sent ? undefined : result.devUrl,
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

router.get(
  "/verify-email",
  asyncHandler(async (req, res) => {
    const token = typeof req.query.token === "string" ? req.query.token : undefined;
    if (!token) return res.redirect(`${env.FRONTEND_URL}/verify-email?status=invalid`);

    const user = await prisma.user.findUnique({ where: { emailVerificationToken: token } });
    if (!user) return res.redirect(`${env.FRONTEND_URL}/verify-email?status=invalid`);

    if (!user.emailVerificationExpiresAt || user.emailVerificationExpiresAt < new Date()) {
      return res.redirect(`${env.FRONTEND_URL}/verify-email?status=expired`);
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { emailVerified: true, emailVerificationToken: null, emailVerificationExpiresAt: null },
    });

    return res.redirect(`${env.FRONTEND_URL}/verify-email?status=success`);
  })
);

router.post(
  "/resend-verification",
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email } = resendVerificationSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email } });

    if (user && !user.emailVerified) {
      await issueVerificationEmail(user.id, user.email);
    }

    res.status(200).json({ message: "If the account exists, a verification email was sent." });
  })
);

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.userId as string } });
    if (!user) throw new HttpError(404, "User not found");
    res.json({ id: user.id, email: user.email, role: user.role });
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
    return res.redirect(`${env.FRONTEND_URL}/oauth-callback?token=${accessToken}`);
  }
);

export default router;
