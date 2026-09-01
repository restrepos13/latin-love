import { Router } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import { getBooleanSetting } from "../../lib/settings";

const router = Router();

// Único propósito: dejar que el frontend sepa, antes de que la persona
// intente usar una función, si ya está prendida — así se puede mostrar
// "Próximamente" en vez de un botón que siempre falla. Sin auth a propósito
// (hasta un visitante sin cuenta puede necesitar saberlo), y expone SOLO los
// flags pensados para esto — nunca el catálogo completo de /admin/settings,
// que sí tiene datos internos (IDs de modelo, tope de gasto).
router.get(
  "/public",
  asyncHandler(async (_req, res) => {
    res.json({
      phoneVerificationEnabled: await getBooleanSetting("phone_verification_enabled"),
    });
  })
);

export default router;
