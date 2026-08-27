import twilio from "twilio";
import { env, twilioEnabled } from "../config/env";

const client = twilioEnabled ? twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN) : undefined;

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
