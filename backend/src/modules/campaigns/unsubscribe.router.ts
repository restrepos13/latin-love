import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { verifyUnsubscribeToken } from "../../lib/unsubscribeToken";

const router = Router();

const querySchema = z.object({
  userId: z.string().min(1),
  token: z.string().min(1),
});

function page(title: string, body: string): string {
  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>${title}</title></head>
  <body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#f5f4f6;padding:60px 16px;text-align:center;">
    <div style="max-width:420px;margin:0 auto;background:#fff;border-radius:16px;padding:32px;">
      <p style="font-size:22px;font-weight:800;color:#111827;margin:0 0 12px 0;">
        <span style="color:#e11d48;">&#9829;</span> Latin-love.com
      </p>
      <p style="font-size:15px;color:#374151;margin:0;">${body}</p>
    </div>
  </body>
</html>`;
}

// Ruta pública sin auth a propósito — quien hace clic en el link de un correo
// no tiene una sesión iniciada en el navegador que lo abre.
router.get(
  "/unsubscribe",
  asyncHandler(async (req, res) => {
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success || !verifyUnsubscribeToken(parsed.data.userId, parsed.data.token)) {
      return res.status(400).send(page("Link inválido", "Este link de desuscripción no es válido."));
    }

    const user = await prisma.user.findUnique({ where: { id: parsed.data.userId }, select: { id: true } });
    if (!user) {
      return res.send(page("Listo", "Ya no vas a recibir más correos de campañas de Latin-love.com."));
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { marketingOptOut: true, marketingOptOutAt: new Date() },
    });

    return res.send(page("Listo", "Ya no vas a recibir más correos de campañas de Latin-love.com."));
  })
);

export default router;
