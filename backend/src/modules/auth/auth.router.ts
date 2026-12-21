import { Response, Router } from "express";
import bcrypt from "bcrypt";
import passport from "passport";
import rateLimit from "express-rate-limit";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { HttpError } from "../../middleware/errorHandler";
import { sendPasswordResetEmail, sendVerificationEmail } from "../../lib/mailer";
import { generateOtpCode, otpCodeMatches } from "../../lib/otp";
import { authenticator } from "../../lib/totp";
import { decryptTwoFactorSecret } from "../../lib/twoFactorSecret";
import {
  REFRESH_COOKIE_MAX_AGE_MS,
  REFRESH_COOKIE_NAME,
  STAFF_REFRESH_COOKIE_MAX_AGE_MS,
  STAFF_REFRESH_TOKEN_TTL_SECONDS,
  signAccessToken,
  signRefreshToken,
  signStaff2FAPendingToken,
  verifyRefreshToken,
  verifyStaff2FAPendingToken,
} from "../../lib/jwt";
import { cookieSecure, env, googleOAuthEnabled } from "../../config/env";
import { getBooleanSetting } from "../../lib/settings";
import {
  loginSchema,
  registerSchema,
  requestPasswordResetSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  staffTwoFactorLoginSchema,
  verifyOtpSchema,
} from "./auth.schemas";
import { requireAuth } from "../../middleware/requireAuth";
import { acceptStaffInviteSchema } from "../admin/staff.schemas";
import "./google.strategy";

const BCRYPT_SALT_ROUNDS = 12;
const OTP_TTL_MS = 15 * 60 * 1000;

// Hash fijo, calculado una sola vez al arrancar, para comparar contra él
// cuando el email no existe — así bcrypt.compare siempre corre, y el tiempo
// de respuesta de "no existe esa cuenta" no se puede distinguir de "existe
// pero la contraseña está mal" (canal de tiempo clásico de enumeración).
const DUMMY_PASSWORD_HASH = bcrypt.hashSync("no-such-account-timing-guard", BCRYPT_SALT_ROUNDS);

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

// Se usa tanto en /login como en /staff-login — cuenta el intento fallido de
// forma atómica (increment, no lectura+escritura) y bloquea la cuenta una vez
// se cruza el umbral. El rate-limit por IP se evade rotando IPs; esto no.
async function registerFailedLogin(userId: string): Promise<void> {
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { failedLoginAttempts: { increment: 1 } },
    select: { failedLoginAttempts: true },
  });
  if (updated.failedLoginAttempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
    await prisma.user.update({
      where: { id: userId },
      data: { lockedUntil: new Date(Date.now() + LOGIN_LOCKOUT_MS) },
    });
  }
}

async function clearFailedLogins(userId: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: { failedLoginAttempts: 0, lockedUntil: null },
  });
}

const MAX_TWO_FACTOR_ATTEMPTS = 5;
const TWO_FACTOR_LOCKOUT_MS = 5 * 60 * 1000;

// Contador PROPIO, separado de registerFailedLogin/clearFailedLogins de
// arriba — ver el comentario en schema.prisma sobre twoFactorFailedAttempts:
// quien no tiene la contraseña nunca llega a este paso, así que compartir el
// contador solo castigaría al caso legítimo (código mal tecleado o reloj del
// teléfono desincronizado).
async function registerFailedTwoFactor(userId: string): Promise<void> {
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { twoFactorFailedAttempts: { increment: 1 } },
    select: { twoFactorFailedAttempts: true },
  });
  if (updated.twoFactorFailedAttempts >= MAX_TWO_FACTOR_ATTEMPTS) {
    await prisma.user.update({
      where: { id: userId },
      data: { twoFactorLockedUntil: new Date(Date.now() + TWO_FACTOR_LOCKOUT_MS) },
    });
  }
}

async function clearFailedTwoFactor(userId: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: { twoFactorFailedAttempts: 0, twoFactorLockedUntil: null },
  });
}

// Prueba `code` contra los hashes bcrypt de los códigos de respaldo en
// paralelo (no secuencial con salida temprana — evitar un canal de tiempo
// sobre qué posición matchea) y devuelve el índice del que coincidió, o -1.
// Un código de respaldo es de un solo uso: quien llama a esto es
// responsable de remover ese índice del array si matchea.
async function findMatchingBackupCodeIndex(code: string, hashes: string[]): Promise<number> {
  const results = await Promise.all(hashes.map((hash) => bcrypt.compare(code, hash)));
  return results.indexOf(true);
}

async function issueVerificationEmail(userId: string, email: string) {
  const emailVerificationCode = generateOtpCode();
  const emailVerificationExpiresAt = new Date(Date.now() + OTP_TTL_MS);
  await prisma.user.update({
    where: { id: userId },
    // Un código nuevo resetea el contador de intentos del anterior — cada
    // código emitido tiene su propio presupuesto de intentos.
    data: { emailVerificationCode, emailVerificationExpiresAt, emailVerificationAttempts: 0 },
  });
  return sendVerificationEmail(email, emailVerificationCode);
}

// Antes esto era un único limiter compartido entre las 6 rutas de abajo —
// agotar el cupo en una (ej. reintentando el registro, o pidiendo reenvíos de
// OTP) dejaba sin cupo a las demás, incluido el login. Cada ruta tiene ahora
// su propio presupuesto independiente.
function makeAuthLimiter(max: number) {
  return rateLimit({ windowMs: 15 * 60 * 1000, max, standardHeaders: true, legacyHeaders: false });
}

const registerLimiter = makeAuthLimiter(10);
const loginLimiter = makeAuthLimiter(10);
// Login de staff: mismo endpoint que va a intentar cualquiera que le dé por
// tocar 5 veces el logo — el bloqueo por cuenta (registerFailedLogin) es la
// defensa real acá, esto es solo para no dejar el endpoint completamente
// abierto a intentos ilimitados desde una sola IP.
const staffLoginLimiter = makeAuthLimiter(10);
// El token es un secreto de 32 bytes al azar (ver admin.router.ts) —
// prácticamente imposible de adivinar sin importar el rate limit, esto es
// solo defensa en profundidad consistente con el resto de este router.
const staffInviteLimiter = makeAuthLimiter(10);
// Presupuesto independiente del de /staff-login — el bloqueo real contra
// fuerza bruta acá es registerFailedTwoFactor (por cuenta), esto es solo
// para no dejar el endpoint completamente abierto a intentos ilimitados
// desde una sola IP, mismo criterio que staffLoginLimiter.
const staffTwoFactorLimiter = makeAuthLimiter(10);
const otpLimiter = makeAuthLimiter(10);
const passwordResetLimiter = makeAuthLimiter(10);

const router = Router();

function setRefreshCookie(res: Response, token: string, maxAgeMs: number = REFRESH_COOKIE_MAX_AGE_MS) {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: cookieSecure,
    sameSite: "strict",
    maxAge: maxAgeMs,
  });
}

router.post(
  "/register",
  registerLimiter,
  asyncHandler(async (req, res) => {
    const { email, password, source } = registerSchema.parse(req.body);

    // Interruptor del panel: permite cortar el registro durante un incidente
    // (por ejemplo si el correo de verificación está fallando y cada alta nueva
    // se queda encerrada) sin desplegar nada. Quien ya tiene cuenta sigue
    // entrando con normalidad.
    if (!(await getBooleanSetting("signups_enabled"))) {
      throw new HttpError(
        503,
        "El registro está cerrado temporalmente. Vuelve a intentarlo en un rato.",
        "SIGNUPS_DISABLED"
      );
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw new HttpError(409, "Email already registered");

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    // Sin paso de verificación por correo: se crea ya verificada, igual que un
    // alta por Google (ver google.strategy.ts) o por invitación de staff — se
    // deja lista para entrar directo, sin código de un solo uso de por medio.
    const user = await prisma.user.create({
      data: { email, passwordHash, emailVerified: true, signupSource: source || "direct" },
    });

    const accessToken = signAccessToken(user.id, user.role);
    const refreshToken = signRefreshToken(user.id, user.tokenVersion);
    setRefreshCookie(res, refreshToken);

    res.status(201).json({ id: user.id, email: user.email, accessToken });
  })
);

router.post(
  "/login",
  loginLimiter,
  asyncHandler(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);

    const user = await prisma.user.findUnique({ where: { email } });

    if (user?.lockedUntil && user.lockedUntil > new Date()) {
      throw new HttpError(429, "Too many failed attempts. Try again in a few minutes.");
    }

    // bcrypt.compare siempre corre, exista o no la cuenta (contra un hash fijo
    // si no existe) — así el tiempo de respuesta no delata si el email está
    // registrado o no. Cortar antes cuando `user` es null (como hacía la
    // versión anterior) es justo el canal de tiempo que esto cierra.
    const valid = user?.passwordHash
      ? await bcrypt.compare(password, user.passwordHash)
      : await bcrypt.compare(password, DUMMY_PASSWORD_HASH).then(() => false);

    if (!valid) {
      if (user) await registerFailedLogin(user.id);
      throw new HttpError(401, "Invalid credentials");
    }

    if (!user!.emailVerified) {
      throw new HttpError(403, "Email not verified", "EMAIL_NOT_VERIFIED");
    }
    if (user!.suspendedAt) throw new HttpError(403, "Account suspended");
    if (user!.pendingDeletionAt) throw new HttpError(403, "Account pending deletion", "ACCOUNT_PENDING_DELETION");

    await clearFailedLogins(user!.id);

    const accessToken = signAccessToken(user!.id, user!.role);
    const refreshToken = signRefreshToken(user!.id, user!.tokenVersion);
    setRefreshCookie(res, refreshToken);

    res.json({ accessToken });
  })
);

// Ruta separada para el login de staff (ver StaffLoginPage.tsx en el
// frontend, la entrada oculta tocando 5 veces el logo) — antes usaba el mismo
// /auth/login y el chequeo de rol pasaba del lado del cliente, lo que dejaba
// a cualquier usuario normal sosteniendo brevemente un access token válido
// antes de que el JS decidiera descartarlo. Acá el rol se verifica en el
// servidor antes de emitir cualquier token, y toda falla (contraseña
// incorrecta, cuenta inexistente, o credenciales válidas pero sin rol de
// staff) responde exactamente igual — nada distingue "esa cuenta existe pero
// no es admin" de "credenciales inválidas".
router.post(
  "/staff-login",
  staffLoginLimiter,
  asyncHandler(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);

    const user = await prisma.user.findUnique({ where: { email } });

    if (user?.lockedUntil && user.lockedUntil > new Date()) {
      throw new HttpError(429, "Too many failed attempts. Try again in a few minutes.");
    }

    const valid = user?.passwordHash
      ? await bcrypt.compare(password, user.passwordHash)
      : await bcrypt.compare(password, DUMMY_PASSWORD_HASH).then(() => false);

    const isStaff = valid && (user!.role === "ADMIN" || user!.role === "DEV");

    if (!isStaff) {
      // Solo cuenta como intento fallido cuando la contraseña estaba mal —
      // una cuenta real sin rol de staff que entra con su propia contraseña
      // correcta no es un intento de adivinar nada.
      if (user && !valid) await registerFailedLogin(user.id);
      console.warn(`[staff-login] denied for ${email} from ${req.ip}`);
      throw new HttpError(401, "Invalid credentials");
    }
    if (user!.suspendedAt) throw new HttpError(403, "Account suspended");

    // La contraseña fue correcta — se limpia el contador de intentos de
    // contraseña acá mismo, sin importar si además hace falta 2FA. El
    // contador de 2FA (si aplica) es uno completamente aparte, ver
    // registerFailedTwoFactor.
    await clearFailedLogins(user!.id);

    if (user!.twoFactorEnabledAt) {
      console.warn(`[staff-login] password ok, 2FA pending for ${email} from ${req.ip}`);
      const pendingToken = signStaff2FAPendingToken(user!.id);
      return res.json({ requires2FA: true, pendingToken });
    }

    // Interruptor del panel (apagado hasta que todo el staff haya activado
    // 2FA): una vez encendido, nadie sin 2FA vuelve a entrar sin configurarlo
    // primero. `setupRequired` (no un 401/403 genérico) para que el frontend
    // pueda mandar directo a la pantalla de activación en vez de mostrar
    // "credenciales inválidas".
    if (await getBooleanSetting("staff_2fa_required")) {
      console.warn(`[staff-login] password ok, 2FA setup required for ${email} from ${req.ip}`);
      return res.status(403).json({ setupRequired: true });
    }

    console.warn(`[staff-login] granted for ${email} (${user!.role}) from ${req.ip}`);

    const accessToken = signAccessToken(user!.id, user!.role);
    const refreshToken = signRefreshToken(user!.id, user!.tokenVersion, STAFF_REFRESH_TOKEN_TTL_SECONDS);
    setRefreshCookie(res, refreshToken, STAFF_REFRESH_COOKIE_MAX_AGE_MS);

    return res.json({ accessToken });
  })
);

// Segundo paso del login de staff cuando la cuenta tiene 2FA activado — ver
// el bloque de arriba. `pendingToken` prueba que ya se pasó por contraseña +
// verificación de rol para ESTE intento de login puntual; no autoriza nada
// más por sí solo.
router.post(
  "/staff-login/2fa",
  staffTwoFactorLimiter,
  asyncHandler(async (req, res) => {
    const { pendingToken, code } = staffTwoFactorLoginSchema.parse(req.body);

    let payload;
    try {
      payload = verifyStaff2FAPendingToken(pendingToken);
    } catch {
      throw new HttpError(401, "Invalid or expired pending login");
    }

    const user = await prisma.user.findUnique({ where: { id: payload.userId } });
    if (!user || !user.twoFactorEnabledAt || !user.twoFactorSecret) {
      throw new HttpError(401, "Invalid or expired pending login");
    }
    if (user.suspendedAt) throw new HttpError(403, "Account suspended");

    if (user.twoFactorLockedUntil && user.twoFactorLockedUntil > new Date()) {
      throw new HttpError(429, "Too many failed attempts. Try again in a few minutes.");
    }

    const secret = decryptTwoFactorSecret(user.twoFactorSecret);
    const validTotp = authenticator.verify({ token: code, secret });

    let matchedBackupIndex = -1;
    if (!validTotp) {
      matchedBackupIndex = await findMatchingBackupCodeIndex(code, user.twoFactorBackupCodes);
    }

    if (!validTotp && matchedBackupIndex === -1) {
      await registerFailedTwoFactor(user.id);
      throw new HttpError(401, "Invalid code");
    }

    if (matchedBackupIndex !== -1) {
      const remaining = [...user.twoFactorBackupCodes];
      remaining.splice(matchedBackupIndex, 1);
      await prisma.user.update({ where: { id: user.id }, data: { twoFactorBackupCodes: remaining } });
    }

    await clearFailedTwoFactor(user.id);
    console.warn(`[staff-login] 2FA verified for ${user.email} (${user.role}) from ${req.ip}`);

    const accessToken = signAccessToken(user.id, user.role);
    const refreshToken = signRefreshToken(user.id, user.tokenVersion, STAFF_REFRESH_TOKEN_TTL_SECONDS);
    setRefreshCookie(res, refreshToken, STAFF_REFRESH_COOKIE_MAX_AGE_MS);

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
    if (user.pendingDeletionAt) throw new HttpError(403, "Account pending deletion", "ACCOUNT_PENDING_DELETION");
    // Un logout o un reset de contraseña incrementan tokenVersion — un refresh
    // token firmado antes de eso (por ejemplo uno robado que el atacante todavía
    // conserve) deja de servir de inmediato en vez de seguir siendo válido hasta
    // que expire por sí solo a los 7 días.
    if (payload.tokenVersion !== user.tokenVersion) {
      throw new HttpError(401, "Invalid or expired refresh token");
    }

    const accessToken = signAccessToken(user.id, user.role);
    res.json({ accessToken });
  })
);

router.post(
  "/logout",
  asyncHandler(async (req, res) => {
    const token = req.cookies?.[REFRESH_COOKIE_NAME];
    if (token) {
      // Best-effort: si el token es válido, invalida esa sesión (y cualquier otro
      // refresh token emitido antes) subiendo tokenVersion. Si ya está vencido,
      // corrupto, o no hay cookie, no hay nada real que revocar — igual se
      // responde 204 y se borra la cookie, el logout del lado del cliente nunca
      // debe depender de que esto tenga éxito.
      try {
        const payload = verifyRefreshToken(token);
        await prisma.user.update({
          where: { id: payload.userId },
          data: { tokenVersion: { increment: 1 } },
        });
      } catch {
        // token inválido/vencido — nada que revocar, se sigue igual.
      }
    }
    res.clearCookie(REFRESH_COOKIE_NAME);
    res.status(204).send();
  })
);

router.post(
  "/verify-otp",
  otpLimiter,
  asyncHandler(async (req, res) => {
    const { email, code } = verifyOtpSchema.parse(req.body);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.emailVerificationCode) {
      throw new HttpError(400, "Invalid or expired code");
    }
    if (!otpCodeMatches(code, user.emailVerificationCode)) {
      // Tope de intentos aparte del rate-limit por IP — un código de 6
      // dígitos solo tiene 900mil valores; sin esto, alguien distribuyendo
      // intentos entre varias IPs tiene una ventana real dentro de los 15
      // minutos que dura el código. Al llegar al tope se invalida el código
      // (obliga a reenviar) en vez de dejarlo abierto a más intentos.
      const attempts = user.emailVerificationAttempts + 1;
      await prisma.user.update({
        where: { id: user.id },
        data:
          attempts >= MAX_OTP_ATTEMPTS
            ? { emailVerificationCode: null, emailVerificationExpiresAt: null, emailVerificationAttempts: 0 }
            : { emailVerificationAttempts: attempts },
      });
      throw new HttpError(400, "Invalid or expired code");
    }
    if (!user.emailVerificationExpiresAt || user.emailVerificationExpiresAt < new Date()) {
      throw new HttpError(400, "Invalid or expired code");
    }
    if (user.suspendedAt) throw new HttpError(403, "Account suspended");
    if (user.pendingDeletionAt) throw new HttpError(403, "Account pending deletion", "ACCOUNT_PENDING_DELETION");

    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerificationCode: null,
        emailVerificationExpiresAt: null,
        emailVerificationAttempts: 0,
      },
    });

    const accessToken = signAccessToken(user.id, user.role);
    const refreshToken = signRefreshToken(user.id, user.tokenVersion);
    setRefreshCookie(res, refreshToken);

    res.json({ accessToken });
  })
);

router.post(
  "/resend-verification",
  otpLimiter,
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
  passwordResetLimiter,
  asyncHandler(async (req, res) => {
    const { email } = requestPasswordResetSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email } });

    let devResetCode: string | undefined;
    // Solo aplica a cuentas con contraseña propia (una cuenta que solo usa
    // Google no tiene passwordHash que resetear) y no suspendidas — de todos
    // modos /reset-password rechaza a una cuenta suspendida al final, esto
    // solo evita mandarle un código que nunca podrá usar.
    if (user?.passwordHash && !user.suspendedAt && !user.pendingDeletionAt) {
      const passwordResetCode = generateOtpCode();
      const passwordResetExpiresAt = new Date(Date.now() + OTP_TTL_MS);
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordResetCode, passwordResetExpiresAt, passwordResetAttempts: 0 },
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
  passwordResetLimiter,
  asyncHandler(async (req, res) => {
    const { email, code, password } = resetPasswordSchema.parse(req.body);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.passwordResetCode) throw new HttpError(400, "Invalid or expired code");
    if (!otpCodeMatches(code, user.passwordResetCode)) {
      const attempts = user.passwordResetAttempts + 1;
      await prisma.user.update({
        where: { id: user.id },
        data:
          attempts >= MAX_OTP_ATTEMPTS
            ? { passwordResetCode: null, passwordResetExpiresAt: null, passwordResetAttempts: 0 }
            : { passwordResetAttempts: attempts },
      });
      throw new HttpError(400, "Invalid or expired code");
    }
    if (!user.passwordResetExpiresAt || user.passwordResetExpiresAt < new Date()) {
      throw new HttpError(400, "Invalid or expired code");
    }
    if (user.suspendedAt) throw new HttpError(403, "Account suspended");
    if (user.pendingDeletionAt) throw new HttpError(403, "Account pending deletion", "ACCOUNT_PENDING_DELETION");

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    // tokenVersion sube acá también — si alguien más tenía un refresh token válido
    // de esta cuenta (el escenario que motivó este cambio: un atacante que haya
    // filtrado el código de reset antes de este fix), cambiar la contraseña lo deja
    // sin sesión de inmediato, no solo hasta que ese token expire por su cuenta.
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        passwordResetCode: null,
        passwordResetExpiresAt: null,
        passwordResetAttempts: 0,
        tokenVersion: { increment: 1 },
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    const accessToken = signAccessToken(updated.id, updated.role);
    const refreshToken = signRefreshToken(updated.id, updated.tokenVersion);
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
      phone: user.phone,
      // Lo consume "Seguridad y verificación" para mostrar el estado real en
      // vez de deducirlo de que la sesión exista.
      emailVerified: user.emailVerified,
      selfieVerifiedAt: user.selfieVerifiedAt,
      idVerifiedAt: user.idVerifiedAt,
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
    const user = req.user as {
      id: string;
      role: "USER" | "ADMIN" | "DEV";
      suspendedAt: Date | null;
      pendingDeletionAt: Date | null;
      tokenVersion: number;
    };
    if (user.suspendedAt) {
      return res.redirect(`${env.FRONTEND_URL}/login?error=suspended`);
    }
    if (user.pendingDeletionAt) {
      return res.redirect(`${env.FRONTEND_URL}/login?error=pending_deletion`);
    }
    const accessToken = signAccessToken(user.id, user.role);
    const refreshToken = signRefreshToken(user.id, user.tokenVersion);
    setRefreshCookie(res, refreshToken);
    const isNew = (req.authInfo as { isNew?: boolean } | undefined)?.isNew;
    const newParam = isNew ? "&isNew=true" : "";
    return res.redirect(`${env.FRONTEND_URL}/oauth-callback?token=${accessToken}${newParam}`);
  }
);

// Pública a propósito (sin requireAuth) — quien la llama todavía no tiene
// cuenta. Solo confirma que el token sirve y para qué rol, sin exponer nada
// más — la pantalla de "configura tu cuenta" la usa para saludar por rol
// antes de pedir la contraseña.
router.get(
  "/staff-invite/:token",
  staffInviteLimiter,
  asyncHandler(async (req, res) => {
    const invite = await prisma.staffInvite.findUnique({ where: { token: req.params.token } });
    if (!invite || invite.status !== "PENDING" || invite.expiresAt < new Date()) {
      throw new HttpError(400, "Invitación inválida o vencida");
    }
    res.json({ email: invite.email, role: invite.role });
  })
);

router.post(
  "/accept-staff-invite",
  staffInviteLimiter,
  asyncHandler(async (req, res) => {
    const { token, password } = acceptStaffInviteSchema.parse(req.body);

    const invite = await prisma.staffInvite.findUnique({ where: { token } });
    if (!invite || invite.status !== "PENDING" || invite.expiresAt < new Date()) {
      throw new HttpError(400, "Invitación inválida o vencida");
    }

    // Puede haber pasado tiempo entre la invitación y que la acepten — si
    // alguien más ya se registró con ese correo mientras tanto (normal,
    // público), no se pisa esa cuenta silenciosamente.
    const existing = await prisma.user.findUnique({ where: { email: invite.email }, select: { id: true } });
    if (existing) throw new HttpError(409, "Ya existe una cuenta con este correo");

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

    const [user] = await prisma.$transaction([
      prisma.user.create({
        data: {
          email: invite.email,
          passwordHash,
          role: invite.role,
          // El correo de la invitación ya prueba que le llegó a esa bandeja
          // — no tiene sentido pedirle un segundo código de verificación
          // aparte para entrar por primera vez.
          emailVerified: true,
        },
      }),
      prisma.staffInvite.update({ where: { id: invite.id }, data: { status: "ACCEPTED", acceptedAt: new Date() } }),
    ]);

    const accessToken = signAccessToken(user.id, user.role);
    const refreshToken = signRefreshToken(user.id, user.tokenVersion);
    setRefreshCookie(res, refreshToken);

    res.status(201).json({ accessToken });
  })
);

export default router;
