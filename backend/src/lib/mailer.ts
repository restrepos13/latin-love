import { Resend } from "resend";
import { env, resendEnabled, devCodesExposed } from "../config/env";
import {
  verificationCodeEmail,
  passwordResetCodeEmail,
  staffInviteEmail,
  staffRoleChangedEmail,
  firstMatchEmail,
} from "./emailTemplates";

const resend = resendEnabled ? new Resend(env.RESEND_API_KEY) : undefined;

// Ver config/env.ts: la exposición del código es opt-in explícito
// (EXPOSE_DEV_CODES="true") y ya no se deduce de NODE_ENV, que en producción
// estaba sin definir y dejaba la fuga abierta.
const devCodeExposureAllowed = !resendEnabled && devCodesExposed;

// El SDK de Resend NO lanza excepción cuando la API rechaza el envío: devuelve
// `{ data, error }` y hay que mirarlo. Ignorarlo hacía que un dominio sin
// verificar, una clave vencida o un rate limit se reportaran como envío
// exitoso — y como el login exige emailVerified, eso encierra fuera de la
// cuenta a todos los usuarios nuevos sin ninguna señal en los logs.
async function sendOrThrow(payload: {
  to: string;
  subject: string;
  html: string;
}): Promise<void> {
  const { error } = await resend!.emails.send({
    from: env.MAIL_FROM,
    to: payload.to,
    subject: payload.subject,
    html: payload.html,
  });

  if (error) {
    console.error("resend.emails.send failed", { subject: payload.subject, error });
    throw new Error(`Resend rechazó el envío: ${error.message ?? "error desconocido"}`);
  }
}

export interface SendCodeEmailResult {
  sent: boolean;
  devCode?: string;
}

export async function sendVerificationEmail(email: string, code: string): Promise<SendCodeEmailResult> {
  if (!resendEnabled || !resend) {
    console.log(`[dev email] Verification code for ${email}: ${code}`);
    return { sent: false, devCode: devCodeExposureAllowed ? code : undefined };
  }

  await sendOrThrow({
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

  await sendOrThrow({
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

// Sin Resend configurado, el link queda solo en consola — igual que el resto
// de correos de un solo código, para poder probar el flujo en local. A
// diferencia de esos, acá no hay "devCode" que devolver por API: el link
// completo con el token ya es visible en el log del servidor.
export async function sendStaffInviteEmail(email: string, role: "DEV" | "ADMIN", inviteUrl: string): Promise<{ sent: boolean }> {
  if (!resendEnabled || !resend) {
    console.log(`[dev email] Staff invite for ${email} (${role}): ${inviteUrl}`);
    return { sent: false };
  }

  await sendOrThrow({
    to: email,
    subject: "Te invitaron al equipo de Latin-love.com",
    html: staffInviteEmail(role, inviteUrl),
  });
  return { sent: true };
}

export async function sendStaffRoleChangedEmail(email: string, role: "DEV" | "ADMIN"): Promise<{ sent: boolean }> {
  if (!resendEnabled || !resend) {
    console.log(`[dev email] Role change for ${email}: now ${role}`);
    return { sent: false };
  }

  await sendOrThrow({
    to: email,
    subject: "Tu acceso en Latin-love.com cambió",
    html: staffRoleChangedEmail(role),
  });
  return { sent: true };
}

// No atrapa el error de Resend hacia arriba (a diferencia de las funciones de
// arriba, que sí lo tragan) — igual criterio que sendCampaignEmail: quien
// llama (npcSwipeScheduler.ts) ya está dentro de su propio try/catch y no
// debe dejar que un envío fallido tumbe el resto del tick.
export async function sendFirstMatchEmail(email: string, matchName: string, chatUrl: string): Promise<{ sent: boolean }> {
  if (!resendEnabled || !resend) {
    console.log(`[dev email] First match email for ${email}: matched with ${matchName}, ${chatUrl}`);
    return { sent: false };
  }

  await sendOrThrow({
    to: email,
    subject: "¡Hiciste tu primer match! 💕",
    html: firstMatchEmail(matchName, chatUrl),
  });
  return { sent: true };
}
