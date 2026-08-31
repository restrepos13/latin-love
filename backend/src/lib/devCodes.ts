// Decide si los códigos de un solo uso (verificación de correo, reset de
// contraseña, OTP de teléfono) pueden viajar en la respuesta HTTP.
//
// Vive aparte de config/env.ts, como función pura, porque un error acá no es un
// bug cualquiera: es toma de cuenta ajena en dos peticiones sabiendo solo un
// correo. Exactamente eso pasó en producción — la regla anterior era
// `NODE_ENV !== "production"`, NODE_ENV no estaba definida en el servidor, el
// default del schema la dejó en "development" y la fuga quedó abierta.
//
// La lección, y el motivo de la firma: un control de seguridad no puede fallar
// abierto cuando falta una variable. Acá el permiso es explícito y afirmativo
// (tiene que decir literalmente "true"), y "no configurado" significa cerrado.
export function shouldExposeDevCodes(exposeFlag: string | undefined, nodeEnv: string): boolean {
  if (exposeFlag !== "true") return false;
  // Segunda capa, por si alguien copia un .env de desarrollo al servidor.
  return nodeEnv !== "production";
}
