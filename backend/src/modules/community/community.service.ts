import { prisma } from "../../lib/prisma";

const PAGE_SIZE = 15;
const RETENTION_PAGES = 5;
const RETENTION_CAP = PAGE_SIZE * RETENTION_PAGES; // 75

// Política de retención por volumen, no por tiempo: una vez que se acumulan
// ~5 páginas de preguntas, se borran las más viejas para no almacenar esto
// indefinidamente. Se llama fire-and-forget (`void trimOldQuestions()`) desde
// el handler de creación — es housekeeping, no debe demorar la respuesta al
// usuario que publicó (mismo patrón que `void createNotification(...)` en
// varios routers). Sin transacción: a este volumen, el peor caso de dos posts
// concurrentes es que el conteo quede momentáneamente 1 fila por encima del
// tope, autocorregido en el siguiente post — no hay excepción ni doble borrado
// posible (`deleteMany` con ids que ya no existen es un no-op).
export async function trimOldQuestions(): Promise<void> {
  const total = await prisma.communityQuestion.count();
  if (total <= RETENTION_CAP) return;
  const stale = await prisma.communityQuestion.findMany({
    orderBy: { createdAt: "asc" },
    take: total - RETENTION_CAP,
    select: { id: true },
  });
  await prisma.communityQuestion.deleteMany({ where: { id: { in: stale.map((s) => s.id) } } });
}
