import { Resend } from "resend";
import { env, resendEnabled } from "../config/env";
import { verificationCodeEmail, passwordResetCodeEmail } from "./emailTemplates";

const resend = resendEnabled ? new Resend(env.RESEND_API_KEY) : undefined;

export interface SendCodeEmailResult {
  sent: boolean;
  devCode?: string;
}

export async function sendVerificationEmail(email: string, code: string): Promise<SendCodeEmailResult> {
  if (!resendEnabled || !resend) {
    console.log(`[dev email] Verification code for ${email}: ${code}`);
    return { sent: false, devCode: code };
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
    return { sent: false, devCode: code };
  }

  await resend.emails.send({
    from: env.MAIL_FROM,
    to: email,
    subject: "Restablece tu contraseña de Latin-love.com",
    html: passwordResetCodeEmail(code),
  });
  return { sent: true };
}
