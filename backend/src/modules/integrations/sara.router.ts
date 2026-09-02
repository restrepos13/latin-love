import { Router } from "express";
import rateLimit from "express-rate-limit";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { HttpError } from "../../middleware/errorHandler";
import { requireSaraServiceKey } from "../../middleware/requireSaraServiceKey";
import { buildHandoffContract } from "../../lib/npcHandoff";

// Sin req.userId (no hay sesión de persona detrás de esto, ver
// requireSaraServiceKey) — por IP, no por usuario, a diferencia de
// bedrockAdminLimiter. Es la respaldo de "pull" del modelo híbrido: Sara solo
// debería llamar acá si perdió un webhook o quiere reconciliar, así que el
// volumen esperado es bajísimo — este límite es para frenar un intento de
// fuerza bruta contra la credencial o contra IDs de handoff al azar, no para
// tráfico legítimo real.
const saraIntegrationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

const router = Router();

// Respaldo de "pull" del modelo híbrido (push por webhook + pull bajo
// demanda) — mismo contrato v1 que manda npcHandoffScheduler.ts por webhook,
// armado por la misma función (buildHandoffContract) para que las dos vías
// nunca puedan desincronizarse. No expone status/attempts/error internos:
// eso es bitácora operativa de Latin Love, no parte del contrato de Sara.
router.get(
  "/handoffs/:id",
  saraIntegrationLimiter,
  requireSaraServiceKey,
  asyncHandler(async (req, res) => {
    // Por externalId (UUIDv4), NUNCA por la PK interna `id` — ver el
    // comentario en schema.prisma. :id en esta ruta es siempre un externalId.
    const handoff = await prisma.npcHandoff.findUnique({
      where: { externalId: req.params.id },
      select: { externalId: true, npcUserId: true, realUserId: true, createdAt: true, payload: true },
    });
    if (!handoff) {
      console.warn(`[sara-integration] pull a handoff inexistente (${req.params.id}) desde ${req.ip}`);
      throw new HttpError(404, "Handoff not found");
    }

    // Única bitácora de "quién leyó qué" en este endpoint — sin esto, si
    // alguna vez se sospecha que la credencial se filtró, no hay forma de
    // reconstruir qué se llegó a leer con ella. No es una tabla de auditoría
    // completa (eso sería sobre-ingeniería para el volumen esperado de este
    // flujo, que es un traspaso rarísimo, no tráfico de producto), pero deja
    // rastro real en los logs de pm2.
    console.log(`[sara-integration] pull de ${handoff.externalId} entregado a ${req.ip}`);
    res.json(buildHandoffContract(handoff));
  })
);

export default router;
