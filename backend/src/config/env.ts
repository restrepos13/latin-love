import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.string().default("development"),
  DATABASE_URL: z.string(),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  JWT_ACCESS_SECRET: z.string(),
  JWT_REFRESH_SECRET: z.string(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_CALLBACK_URL: z.string().optional(),
  FRONTEND_URL: z.string().default("http://localhost:5173"),
  BACKEND_URL: z.string().default("http://localhost:4000"),
  PORT: z.coerce.number().default(4000),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  AWS_REGION: z.string().optional(),
  S3_BUCKET_NAME: z.string().optional(),
  BEDROCK_MODEL_ID: z.string().optional(),
  // ID exacto del inference profile de Claude Sonnet en Bedrock (mismo formato
  // que BEDROCK_MODEL_ID, ej. con prefijo "us."). Reusa el mismo cliente/
  // credenciales de AWS que Haiku — solo cambia qué modelo se invoca.
  BEDROCK_SONNET_MODEL_ID: z.string().optional(),
  // Nivel premium de la cascada ("sol") — también vía Bedrock, mismo cliente/
  // credenciales que Haiku/Sonnet, solo cambia el modelo invocado.
  BEDROCK_SOL_MODEL_ID: z.string().optional(),
  // Stable Image Ultra vive en una región de Bedrock distinta a AWS_REGION —
  // reusa AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY, pero necesita su propio
  // cliente scoped a esta región.
  BEDROCK_IMAGE_REGION: z.string().optional(),
  BEDROCK_IMAGE_MODEL_ID: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().default("Latin-love.com <no-reply@latinlove.local>"),
  COOKIE_SECURE: z.enum(["true", "false"]).optional(),
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().default("mailto:soporte@latin-love.com"),
  // Firma el link de "darse de baja" de campañas (ver campaigns.router.ts) —
  // secreto propio, no se reusa JWT_ACCESS_SECRET, porque este token no debe
  // expirar nunca (alguien debe poder desuscribirse de un correo de hace un
  // año) y los secretos de JWT en este proyecto siempre implican expiración.
  UNSUBSCRIBE_SECRET: z.string(),
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  // Formato exigido por Twilio: "whatsapp:+14155238886"
  TWILIO_WHATSAPP_FROM: z.string().optional(),
  // Número normal de Twilio para SMS (verificación de teléfono) — distinto
  // del remitente de WhatsApp de arriba, que solo sirve para WhatsApp
  // Business y no puede mandar SMS.
  TWILIO_SMS_FROM: z.string().optional(),
});

export const env = envSchema.parse(process.env);

export const cookieSecure = env.COOKIE_SECURE ? env.COOKIE_SECURE === "true" : env.NODE_ENV === "production";

export const googleOAuthEnabled = Boolean(
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_CALLBACK_URL
);

export const s3Enabled = Boolean(
  env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY && env.AWS_REGION && env.S3_BUCKET_NAME
);

// BEDROCK_MODEL_ID debe ser un inference profile (ej. "us.anthropic.claude-haiku-4-5-..."),
// no el modelId "pelado" — la mayoría de regiones de Bedrock exigen cross-region inference
// para los modelos Claude más nuevos. Se copia tal cual desde la consola de Bedrock del usuario.
export const bedrockEnabled = Boolean(
  env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY && env.AWS_REGION && env.BEDROCK_MODEL_ID
);

// Reusa el mismo cliente/credenciales de Bedrock que Haiku (bedrockEnabled) —
// solo se agrega el requisito de tener el inference profile de Sonnet.
export const sonnetEnabled = Boolean(bedrockEnabled && env.BEDROCK_SONNET_MODEL_ID);

// Mismo cliente/credenciales de Bedrock que Haiku/Sonnet — el nivel premium
// también vive en Bedrock, no en una API separada.
export const solEnabled = Boolean(bedrockEnabled && env.BEDROCK_SOL_MODEL_ID);

// No depende de bedrockEnabled — usa las mismas credenciales AWS, pero un
// cliente scoped a otra región (BEDROCK_IMAGE_REGION), así que puede estar
// activo aunque BEDROCK_MODEL_ID (región AWS_REGION) no lo esté, o viceversa.
export const imageGenEnabled = Boolean(
  env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY && env.BEDROCK_IMAGE_REGION && env.BEDROCK_IMAGE_MODEL_ID
);

export const smtpEnabled = Boolean(env.SMTP_HOST && env.SMTP_PORT && env.SMTP_USER && env.SMTP_PASS);

export const resendEnabled = Boolean(env.RESEND_API_KEY);

export const pushEnabled = Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);

export const twilioEnabled = Boolean(
  env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_WHATSAPP_FROM
);

export const twilioSmsEnabled = Boolean(
  env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_SMS_FROM
);
