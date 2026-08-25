import nodemailer from "nodemailer";
import { env, smtpEnabled } from "../config/env";

const transporter = smtpEnabled
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    })
  : undefined;

export interface SendVerificationEmailResult {
  sent: boolean;
  devUrl?: string;
}

export async function sendVerificationEmail(
  email: string,
  verifyUrl: string
): Promise<SendVerificationEmailResult> {
  if (!smtpEnabled || !transporter) {
    console.log(`[dev email] Verification link for ${email}: ${verifyUrl}`);
    return { sent: false, devUrl: verifyUrl };
  }

  await transporter.sendMail({
    from: env.MAIL_FROM,
    to: email,
    subject: "Verifica tu correo en Latin Love",
    html: `<p>Confirma tu cuenta haciendo clic en el siguiente enlace:</p><p><a href="${verifyUrl}">${verifyUrl}</a></p>`,
  });
  return { sent: true };
}
