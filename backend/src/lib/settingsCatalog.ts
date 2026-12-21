import { env } from "../config/env";

/**
 * Catálogo de todo lo que se puede cambiar en caliente desde el panel.
 *
 * Es deliberadamente un catálogo cerrado y no un almacén libre de clave/valor:
 * así el panel puede dibujar el control correcto para cada ajuste, validar
 * antes de guardar, y —lo más importante— nadie puede crear una clave con una
 * errata que después nadie encuentra. Una clave que no está acá se ignora.
 *
 * El valor por defecto sale de la variable de entorno correspondiente, así que
 * con la tabla vacía el sistema se comporta igual que antes de que existiera.
 */

export type SettingType = "boolean" | "string" | "number" | "url";

export interface SettingDefinition {
  key: string;
  type: SettingType;
  group: "Funciones" | "Inteligencia artificial" | "Operación";
  label: string;
  description: string;
  /** Valor usado cuando no hay fila en la tabla. */
  defaultValue: string;
  /** Solo para type "number". */
  min?: number;
  max?: number;
}

export const SETTINGS: SettingDefinition[] = [
  // ---- Interruptores de emergencia -------------------------------------
  {
    key: "signups_enabled",
    type: "boolean",
    group: "Funciones",
    label: "Registro de usuarios nuevos",
    description:
      "Al apagarlo, nadie puede crear una cuenta. Quien ya tiene cuenta entra y usa la app con normalidad.",
    defaultValue: "true",
  },
  {
    key: "ai_replies_enabled",
    type: "boolean",
    group: "Funciones",
    label: "Respuestas del personaje IA",
    description:
      "Apágalo si el gasto se dispara o el modelo responde mal. El personaje deja de contestar; el resto del chat entre personas sigue igual.",
    defaultValue: "true",
  },
  {
    key: "translation_enabled",
    type: "boolean",
    group: "Funciones",
    label: "Traducción automática de mensajes",
    description:
      "Apágalo para dejar de traducir en toda la app. Cada quien recibirá los mensajes tal cual se escribieron.",
    defaultValue: "true",
  },
  {
    key: "phone_verification_enabled",
    type: "boolean",
    group: "Funciones",
    label: "Verificación de número de teléfono",
    description:
      "Actívalo cuando Twilio esté configurado (TWILIO_ACCOUNT_SID/AUTH_TOKEN/SMS_FROM). Mientras esté apagado, la sección de teléfono en Configuración muestra \"Próximamente\" en vez de un botón que fallaría al intentar mandar el SMS.",
    defaultValue: "false",
  },
  {
    key: "photo_face_check_enabled",
    type: "boolean",
    group: "Funciones",
    label: "Avisar si una foto no muestra un rostro",
    description:
      "Al subir una foto (onboarding o perfil), avisa sin bloquear cuando no se detecta un rostro — la foto se guarda igual. Requiere credenciales de AWS ya configuradas (las mismas de S3/Bedrock). Apágalo si no hace falta pedir esta validación.",
    defaultValue: "true",
  },
  {
    key: "maintenance_mode",
    type: "boolean",
    group: "Operación",
    label: "Modo mantenimiento",
    description:
      "Bloquea la app para los usuarios con un aviso, dejando el panel interno accesible. Úsalo mientras arreglas algo grave.",
    defaultValue: "false",
  },
  {
    key: "maintenance_message",
    type: "string",
    group: "Operación",
    label: "Mensaje de mantenimiento",
    description: "Lo que verán los usuarios mientras el modo mantenimiento esté activo.",
    defaultValue: "Estamos haciendo una mejora rápida. Volvemos en unos minutos.",
  },
  {
    key: "staff_2fa_required",
    type: "boolean",
    group: "Operación",
    label: "Exigir 2FA a todo el staff",
    description:
      "Al activarlo, ninguna cuenta ADMIN/DEV sin 2FA configurado puede volver a entrar al panel — se le pide activarlo primero. Actívalo solo cuando confirmes que todo el equipo ya lo configuró en 'Mi seguridad'.",
    defaultValue: "false",
  },
  {
    key: "handoff_endpoint_url",
    type: "url",
    group: "Funciones",
    label: "URL de traspaso de conversaciones",
    description:
      "A dónde se manda el contexto de la conversación cuando el bot maestro comparte su número. Vacío = no se manda nada, los traspasos quedan en espera hasta que se configure.",
    defaultValue: env.HANDOFF_ENDPOINT_URL ?? "",
  },

  // ---- Inteligencia artificial -----------------------------------------
  {
    key: "bedrock_model_id",
    type: "string",
    group: "Inteligencia artificial",
    label: "Modelo base (Haiku)",
    description:
      "ID del inference profile en Bedrock. Suele llevar prefijo de región, por ejemplo us.anthropic.…",
    defaultValue: env.BEDROCK_MODEL_ID ?? "",
  },
  {
    key: "bedrock_sonnet_model_id",
    type: "string",
    group: "Inteligencia artificial",
    label: "Modelo intermedio (Sonnet)",
    description: "Se usa en conversaciones más complejas. Vacío lo desactiva.",
    defaultValue: env.BEDROCK_SONNET_MODEL_ID ?? "",
  },
  {
    key: "bedrock_sol_model_id",
    type: "string",
    group: "Inteligencia artificial",
    label: "Modelo premium",
    description: "El nivel más caro de la cascada. Vacío lo desactiva.",
    defaultValue: env.BEDROCK_SOL_MODEL_ID ?? "",
  },
  {
    key: "ai_daily_budget_usd",
    type: "number",
    group: "Inteligencia artificial",
    label: "Tope de gasto diario (USD)",
    description:
      "Al superarlo, las funciones de IA dejan de responder hasta el día siguiente. 0 desactiva el tope.",
    defaultValue: "0",
    min: 0,
    max: 10000,
  },
];

export const SETTINGS_BY_KEY = new Map(SETTINGS.map((setting) => [setting.key, setting]));

// Valida y normaliza lo que llega del panel antes de guardarlo. Devuelve null
// si el valor no sirve para el tipo declarado — el endpoint responde 400 en vez
// de guardar basura que después rompa una llamada a Bedrock en producción.
export function normalizeSettingValue(definition: SettingDefinition, raw: unknown): string | null {
  if (definition.type === "boolean") {
    if (raw === true || raw === "true") return "true";
    if (raw === false || raw === "false") return "false";
    return null;
  }

  if (definition.type === "number") {
    const parsed = typeof raw === "number" ? raw : Number(raw);
    if (!Number.isFinite(parsed)) return null;
    if (definition.min !== undefined && parsed < definition.min) return null;
    if (definition.max !== undefined && parsed > definition.max) return null;
    return String(parsed);
  }

  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().slice(0, 500);

  if (definition.type === "url" && trimmed !== "") {
    // handoff_endpoint_url viaja con datos reales de la persona (nombre,
    // ciudad, resumen de la relación, el número que el bot compartió) — nunca
    // debe poder guardarse una URL en texto plano salvo para pruebas locales.
    // Rechazar acá, al guardar, es más seguro que confiar en que quien lo
    // configure recuerde ponerle https:// — el error se ve de inmediato en el
    // panel en vez de descubrirse cuando alguien intercepte tráfico real.
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      return null;
    }
    const isLocalhost = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLocalhost)) return null;
  }

  // Se permite vacío a propósito: es como se desactiva un modelo opcional.
  return trimmed;
}
