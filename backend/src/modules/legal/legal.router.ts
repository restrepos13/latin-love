import { Router } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import { HttpError } from "../../middleware/errorHandler";
import { getLegalContent, type LegalDocumentType } from "../../lib/legalContent";

const router = Router();

// Público a propósito: se lee desde el modal de aceptación de términos
// (antes de que la cuenta exista de verdad) y desde /terms, /privacy — nadie
// de eso tiene sesión iniciada todavía.
router.get(
  "/:type",
  asyncHandler(async (req, res) => {
    const type = req.params.type.toUpperCase();
    if (type !== "TERMS" && type !== "PRIVACY") throw new HttpError(404, "Not found");
    res.json(await getLegalContent(type as LegalDocumentType));
  })
);

export default router;
