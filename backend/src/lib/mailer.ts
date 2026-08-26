import { Resend } from "resend";
import { env, resendEnabled } from "../config/env";
import { verificationCodeEmail, passwordResetCodeEmail } from "./emailTemplates";

const resend = resendEnabled ? new Resend(env.RESEND_API_KEY) : undefined;

// Además de "¿está Resend configurado?", exige que NO estemos en producción —
// a propósito, en dos capas independientes. Si alguna vez se despliega a
// producción sin RESEND_API_KEY por error, esta segunda capa es lo único que
// evita que /auth/request-password-reset devuelva el código de reset directo
// en la respuesta a cualquiera sin sesión: eso es toma de cuenta completa en
// dos peticiones, no un detalle menor.
const devCodeExposureAllowed = !resendEnabled && env.NODE_ENV !== "production";

export interface SendCodeEmailResult {
  sent: boolean;
  devCode?: string;
}

export async function sendVerificationEmail(email: string, code: string): Promise<SendCodeEmailResult> {
  if (!resendEnabled || !resend) {
    console.log(`[dev email] Verification code for ${email}: ${code}`);
    return { sent: false, devCode: devCodeExposureAllowed ? code : undefined };
  }

  await resend.emails.send({
    from: env.MAIL_FROM,
    to: email,
    subject: "Tu código de verificación de Latin-love.com",
    html: verificationCodeEmail(code),
  });
  return { sent: true };
}

export async function sendPasswordResetEmail(email: string, code: string): Promise<SendCodeEmailResult> {
  if (!resendEnabled || !resend) {
    console.log(`[dev email] Password reset code for ${email}: ${code}`);
    return { sent: false, devCode: devCodeExposureAllowed ? code : undefined };
  }

  await resend.emails.send({
    from: env.MAIL_FROM,
    to: email,
    subject: "Restablece tu contraseña de Latin-love.com",
    html: passwordResetCodeEmail(code),
  });
  return { sent: true };
}
