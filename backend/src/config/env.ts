import "dotenv/config";
import { z } from "zod";
import { shouldExposeDevCodes } from "../lib/devCodes";

// Exportado únicamente para poder probar sus reglas (mínimo de longitud,
// distinción entre HANDOFF_API_KEY/SARA_SERVICE_API_KEY) con objetos de
// prueba en env.test.ts, sin tocar el process.env real ni la caché de
// módulos — env.ts se ejecuta una sola vez al arrancar el proceso.
export const envSchema = z.object({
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
  // El bucket de fotos puede vivir en una región de S3 distinta a AWS_REGION
  // (la que usa Bedrock) — mismo patrón que BEDROCK_IMAGE_REGION más abajo.
  // Si no se define, storage.ts cae a AWS_REGION (compatible con como
  // funcionaba antes de que existiera esta variable).
  S3_REGION: z.string().optional(),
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
  // Devuelve los códigos de un solo uso (verificación de correo, reset de
  // contraseña, OTP de teléfono) dentro de la respuesta HTTP, para poder
  // desarrollar sin proveedor de correo ni de SMS.
  //
  // Es OPT-IN EXPLÍCITO y nunca se deduce de NODE_ENV. Antes se deducía, y en
  // producción NODE_ENV no estaba definido: el default "development" del schema
  // dejó la fuga abierta y cualquiera podía tomar una cuenta ajena en dos
  // peticiones sabiendo solo el correo. Un fallo de seguridad no puede depender
  // de que una variable esté presente — tiene que fallar cerrado. Ahora, si
  // esto no dice exactamente "true", no se expone nada.
  EXPOSE_DEV_CODES: z.string().optional(),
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
  // A dónde se manda el contexto de la conversación cuando el bot maestro
  // comparte su número (ver npcHandoffScheduler.ts). Es hot-reloadable desde
  // el panel (setting "handoff_endpoint_url", ver settingsCatalog.ts) — esto
  // solo le da un valor por defecto inicial, igual que BEDROCK_MODEL_ID.
  HANDOFF_ENDPOINT_URL: z.string().optional(),
  // Credencial del endpoint externo, si la pide — es un secreto, así que va
  // por variable de entorno y no por el panel de Settings (que nunca guarda
  // secretos, ver settingsCatalog.ts). Mínimo 32 caracteres: sin un piso de
  // longitud, un valor corto puesto "por ahora" (o un placeholder que nadie
  // reemplazó) pasaría la validación igual y se volvería el único guardián
  // real de un endpoint con datos sensibles — mejor que el arranque falle
  // fuerte a que ese descuido quede en producción sin que nada lo note.
  HANDOFF_API_KEY: z.string().min(32, "HANDOFF_API_KEY debe tener al menos 32 caracteres si se configura").optional(),
  // Credencial que Sara debe presentar para llamar de vuelta a Latin Love
  // (GET /integrations/sara/handoffs/:id, ver modules/integrations/sara.router.ts).
  // A propósito un secreto DISTINTO de HANDOFF_API_KEY: ese es el que Latin
  // Love manda HACIA Sara (prueba que la llamada saliente es nuestra); este es
  // el que Sara manda HACIA ACÁ (prueba que la llamada entrante es de ellos).
  // Compartir uno solo para las dos direcciones significaría que quien ya
  // tiene el primero (Sara, legítimamente) también podría hacerse pasar por
  // el segundo — cada dirección de confianza necesita su propia llave,
  // rotable por separado. El .refine() de abajo hace esa regla real, no solo
  // un comentario.
  SARA_SERVICE_API_KEY: z
    .string()
    .min(32, "SARA_SERVICE_API_KEY debe tener al menos 32 caracteres si se configura")
    .optional(),
  // Secreto para firmar el body del webhook con HMAC-SHA256 (header
  // X-LatinLove-Signature, ver npcHandoffScheduler.ts) — a pedido del equipo
  // de Sara, que soporta Bearer y/o firma. Es un secreto MÁS, no un
  // reemplazo de HANDOFF_API_KEY: el Bearer prueba quién llama, la firma
  // prueba que el body que llegó es exactamente el que se mandó (protege
  // contra un proxy/intermediario que altere el payload en tránsito, algo
  // que el Bearer solo no cubre). Opcional: si no se configura, el webhook
  // sigue mandándose solo con el header Authorization, igual que antes.
  HANDOFF_WEBHOOK_SIGNING_SECRET: z
    .string()
    .min(32, "HANDOFF_WEBHOOK_SIGNING_SECRET debe tener al menos 32 caracteres si se configura")
    .optional(),
  // Cifra el secreto TOTP de 2FA en reposo (ver lib/twoFactorSecret.ts) — un
  // TOTP es una llave simétrica que NO expira nunca; si se filtra por un
  // backup de DB o una réplica mal configurada (sin acceso al .env), un
  // atacante genera códigos válidos para siempre sin que nadie lo note.
  // Igual que HANDOFF_API_KEY: opcional con mínimo de 32 caracteres, y quien
  // intente activar 2FA sin esto configurado recibe un 501 claro en vez de
  // tumbar el arranque del proceso entero. Con solo un puñado de cuentas
  // staff, si esta llave rota alguna vez, el runbook más simple es borrar
  // twoFactorSecret/twoFactorEnabledAt/twoFactorBackupCodes de todas y que
  // cada quien reactive 2FA — no vale la pena versionar la llave.
  TWO_FACTOR_ENCRYPTION_KEY: z
    .string()
    .min(32, "TWO_FACTOR_ENCRYPTION_KEY debe tener al menos 32 caracteres si se configura")
    .optional(),
  // Secreto PROPIO para el JWT de "2FA pendiente" emitido por /auth/staff-login
  // cuando la contraseña es correcta pero falta el segundo factor — no se
  // reusa JWT_ACCESS_SECRET (mismo motivo que access/refresh están separados:
  // si un futuro cambio en verifyAccessToken debilitara el chequeo de `type`,
  // un secreto compartido convertiría un token de "falta 2FA" en uno de
  // acceso real). Requerido: una vez desplegado, es parte del camino normal
  // de login de staff, no una integración opcional.
  STAFF_2FA_PENDING_SECRET: z.string(),
})
  // Sin esto, provisionar dos de estas tres credenciales con el mismo valor
  // por error (un solo secreto "para la integración de Sara", copiado varias
  // veces) deja que quien tiene una legítimamente también pueda hacerse
  // pasar por la otra — el arranque debe fallar antes de que eso llegue a
  // producción, no confiar en que quien configure las variables se acuerde
  // de la regla de los comentarios de cada una.
  .refine(
    (data) => {
      const secrets = [data.HANDOFF_API_KEY, data.SARA_SERVICE_API_KEY, data.HANDOFF_WEBHOOK_SIGNING_SECRET].filter(
        (value): value is string => Boolean(value)
      );
      return new Set(secrets).size === secrets.length;
    },
    {
      message:
        "HANDOFF_API_KEY, SARA_SERVICE_API_KEY y HANDOFF_WEBHOOK_SIGNING_SECRET deben ser secretos distintos entre sí — cada uno prueba algo distinto (que Latin Love llama a Sara, que Sara llama a Latin Love, que el body del webhook no fue alterado).",
      path: ["SARA_SERVICE_API_KEY"],
    }
  );

export const env = envSchema.parse(process.env);

export const cookieSecure = env.COOKIE_SECURE ? env.COOKIE_SECURE === "true" : env.NODE_ENV === "production";

// La regla vive en lib/devCodes.ts como función pura para poder cubrirla con
// tests — incluido el caso exacto que se filtró en producción.
export const devCodesExposed = shouldExposeDevCodes(env.EXPOSE_DEV_CODES, env.NODE_ENV);

export const googleOAuthEnabled = Boolean(
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_CALLBACK_URL
);

export const s3Enabled = Boolean(
  env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY && env.AWS_REGION && env.S3_BUCKET_NAME
);

// Mismas credenciales que s3Enabled, sin bucket propio — Rekognition no
// almacena nada, solo analiza el buffer que ya se manda en la request.
export const faceDetectionEnabled = Boolean(env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY && env.AWS_REGION);

// Sin esta credencial configurada, GET /integrations/sara/handoffs/:id
// rechaza TODO con 503 en vez de aceptar sin validar — un secreto ausente
// nunca puede equivaler a "endpoint abierto" (mismo criterio que
// devCodesExposed arriba).
export const saraIntegrationEnabled = Boolean(env.SARA_SERVICE_API_KEY);

// Si esto falta, /admin/2fa/setup responde 501 en vez de guardar un secreto
// TOTP sin cifrar — ver TWO_FACTOR_ENCRYPTION_KEY arriba.
export const twoFactorConfigured = Boolean(env.TWO_FACTOR_ENCRYPTION_KEY);

// BEDROCK_MODEL_ID debe ser un inference profile (ej. "us.anthropic.claude-haiku-4-5-..."),
// no el modelId "pelado" — la mayoría de regiones de Bedrock exigen cross-region inference
// para los modelos Claude más nuevos. Se copia tal cual desde la consola de Bedrock del usuario.
export const bedrockEnabled = Boolean(
  env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY && env.AWS_REGION && env.BEDROCK_MODEL_ID
);

// Los niveles Sonnet y "sol" ya NO se controlan desde acá: su interruptor es
// tener un ID de modelo configurado, que se lee en caliente desde el panel
// (ver tierEnabled en lib/npcReply.ts). Calcularlo al arrancar desde el entorno
// hacía que el ajuste del panel fuera un no-op en cualquier servidor donde la
// variable no estuviera definida.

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
