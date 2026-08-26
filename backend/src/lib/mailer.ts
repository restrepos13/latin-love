import { Resend } from "resend";
import { env, resendEnabled } from "../config/env";

const resend = resendEnabled ? new Resend(env.RESEND_API_KEY) : undefined;

export interface SendVerificationEmailResult {
  sent: boolean;
  devCode?: string;
}

export async function sendVerificationEmail(
  email: string,
  code: string
): Promise<SendVerificationEmailResult> {
  if (!resendEnabled || !resend) {
    console.log(`[dev email] Verification code for ${email}: ${code}`);
    return { sent: false, devCode: code };
  }

  await resend.emails.send({
    from: env.MAIL_FROM,
    to: email,
    subject: "Tu código de verificación de Latin Love",
    html: `<p>Tu código de verificación es:</p><p style="font-size:32px;font-weight:bold;letter-spacing:4px;">${code}</p><p>Vence en 15 minutos.</p>`,
  });
  return { sent: true };
}
