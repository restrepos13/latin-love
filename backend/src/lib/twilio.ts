import twilio from "twilio";
import { env, twilioEnabled, twilioSmsEnabled } from "../config/env";

// Un solo cliente para las credenciales de cuenta compartidas — WhatsApp y
// SMS solo difieren en cuál número "from" está configurado, así que el
// cliente se arma si hay credenciales, y cada función de envío chequea su
// propio flag (`twilioEnabled`/`twilioSmsEnabled`) por separado.
const client =
  env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN
    ? twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN)
    : undefined;

export interface SendWhatsappTemplateInput {
  toPhone: string;
  templateSid: string;
  variables: Record<string, string>;
}

// WhatsApp Business exige plantillas pre-aprobadas por Meta para mensajes que
// la empresa inicia fuera de una ventana de 24h de soporte — no se puede
// mandar texto libre como en el correo, por eso esto recibe un SID de
// plantilla + variables, no un cuerpo de texto. No atrapa errores (igual que
// sendCampaignEmail) — campaignSender.ts necesita ver la falla real para
// decidir si reintenta o marca FAILED.
export async function sendWhatsappTemplate({ toPhone, templateSid, variables }: SendWhatsappTemplateInput): Promise<{ sent: boolean }> {
  if (!twilioEnabled || !client) {
    console.log(`[dev whatsapp] Template ${templateSid} to ${toPhone}:`, variables);
    return { sent: false };
  }

  await client.messages.create({
    from: env.TWILIO_WHATSAPP_FROM,
    to: `whatsapp:${toPhone}`,
    contentSid: templateSid,
    contentVariables: JSON.stringify(variables),
  });
  return { sent: true };
}

// SMS normal (no WhatsApp) — usada hoy solo para verificar el número de
// teléfono desde Configuración (ver profile/phone.router.ts). No atrapa
// errores, igual que sendWhatsappTemplate/sendCampaignEmail — el llamador
// decide qué hacer con la falla.
export async function sendSms(toPhone: string, body: string): Promise<{ sent: boolean }> {
  if (!twilioSmsEnabled || !client) {
    console.log(`[dev sms] To ${toPhone}: ${body}`);
    return { sent: false };
  }

  await client.messages.create({ from: env.TWILIO_SMS_FROM, to: toPhone, body });
  return { sent: true };
}
