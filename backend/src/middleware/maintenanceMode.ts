import { NextFunction, Request, Response } from "express";
import { getBooleanSetting, getStringSetting } from "../lib/settings";

// Rutas que siguen vivas durante el mantenimiento. Sin esto, activar el modo
// dejaría al propio equipo fuera del panel — es decir, sin forma de apagarlo.
// /integrations vive acá también: es tráfico service-to-service (Sara pidiendo
// un handoff ya generado), no un usuario usando el producto — no tiene
// sentido que el mantenimiento del producto bloquee una integración que no
// toca ninguna de las partes en mantenimiento.
const ALWAYS_ALLOWED = ["/admin", "/auth", "/health", "/integrations"];

/**
 * Devuelve 503 a los usuarios mientras el modo mantenimiento esté activo,
 * dejando el panel interno y la autenticación accesibles.
 *
 * Se salta por completo para cuentas de staff: no basta con permitir /admin,
 * porque el panel también lee endpoints de producto (por ejemplo el listado de
 * personajes) y quedaría a medias.
 */
export async function maintenanceMode(req: Request, res: Response, next: NextFunction) {
  if (ALWAYS_ALLOWED.some((prefix) => req.path.startsWith(prefix))) return next();

  // requireAuth aún no corrió en este punto para muchas rutas, así que el rol
  // puede no estar disponible; cuando lo está (peticiones ya autenticadas por
  // un middleware previo) se respeta.
  if (req.userRole === "ADMIN" || req.userRole === "DEV") return next();

  try {
    if (!(await getBooleanSetting("maintenance_mode"))) return next();
  } catch {
    // Si no se puede leer el ajuste, se deja pasar: un fallo al consultar la
    // configuración no debe tumbar la app entera.
    return next();
  }

  const message = await getStringSetting("maintenance_message");
  return res.status(503).json({ message, code: "MAINTENANCE_MODE" });
}
