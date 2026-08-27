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

export interface SendCampaignEmailInput {
  to: string;
  subject: string;
  html: string;
  unsubscribeUrl: string;
}

// A diferencia de las dos funciones de arriba, esta SÍ deja que un error de
// Resend se propague (no lo atrapa) — campaignSender.ts necesita distinguir
// una falla real (marca el destinatario FAILED) de una limitación temporal
// como un 429 (lo reintenta más tarde), y solo puede hacer eso si el error
// llega hasta allá.
export async function sendCampaignEmail({ to, subject, html, unsubscribeUrl }: SendCampaignEmailInput): Promise<{ sent: boolean }> {
  if (!resendEnabled || !resend) {
    console.log(`[dev email] Campaign email to ${to}: ${subject}`);
    return { sent: false };
  }

  // El SDK de Resend no lanza en fallas de la API — devuelve {data, error}.
  // Se relanza acá como excepción real (con el statusCode adentro) para que
  // campaignSender.ts pueda tratar un 429/5xx distinto de una falla terminal.
  const { error } = await resend.emails.send({
    from: env.MAIL_FROM,
    to,
    subject,
    html,
    headers: {
      "List-Unsubscribe": `<${unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  });
  if (error) throw Object.assign(new Error(error.message), { statusCode: error.statusCode ?? undefined });

  return { sent: true };
}
