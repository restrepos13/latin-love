import { prisma } from "./prisma";

// Techo por fuente — evita que un usuario con miles de swipes tire abajo el
// panel de un tirón; alcanza de sobra para lo que de verdad importa acá
// (patrones de comportamiento recientes, no un export contable completo).
const PER_SOURCE_CAP = 100;
// Techo de la línea de tiempo combinada, después de mezclar todas las
// fuentes y ordenar por fecha — más angosto que la suma de los caps por
// fuente a propósito, para que la vista por defecto sea "lo más reciente",
// no "todo lo que entra en memoria".
const TIMELINE_CAP = 150;

export interface TimelineItem {
  type: string;
  at: Date;
  summary: string;
  metadata?: Record<string, unknown>;
}

export interface UserActivityResult {
  counts: {
    swipesSent: number;
    likesSent: number;
    swipesReceived: number;
    likesReceived: number;
    matches: number;
    messagesSent: number;
    reportsMade: number;
    reportsReceived: number;
    blocksMade: number;
    blocksReceived: number;
    communityQuestions: number;
    communityComments: number;
    communityLikes: number;
  };
  timeline: TimelineItem[];
}

// Todo lo que esta persona hizo (o le hicieron), en una sola línea de tiempo
// — pensado para soporte/moderación: entender rápido el patrón de
// comportamiento real de una cuenta puntual sin tener que cruzar a mano media
// docena de tablas. No reemplaza el detalle específico que ya tienen otras
// pantallas (ej. la ficha completa de conversación con un NPC en
// /admin/users con DEV) — esto es la vista panorámica.
export async function getUserActivityTimeline(userId: string): Promise<UserActivityResult> {
  const [
    swipesSent,
    swipesReceived,
    matchesAsA,
    matchesAsB,
    messagesSent,
    reportsMade,
    reportsReceived,
    blocksMade,
    blocksReceived,
    communityQuestions,
    communityComments,
    communityLikes,
    auditAsTarget,
  ] = await Promise.all([
    prisma.swipe.findMany({
      where: { fromUserId: userId },
      orderBy: { createdAt: "desc" },
      take: PER_SOURCE_CAP,
      include: { toUser: { select: { email: true, isNpc: true, profile: { select: { name: true } } } } },
    }),
    prisma.swipe.findMany({
      where: { toUserId: userId },
      orderBy: { createdAt: "desc" },
      take: PER_SOURCE_CAP,
      include: { fromUser: { select: { email: true, isNpc: true, profile: { select: { name: true } } } } },
    }),
    prisma.match.findMany({
      where: { userAId: userId },
      orderBy: { createdAt: "desc" },
      take: PER_SOURCE_CAP,
      include: { userB: { select: { email: true, profile: { select: { name: true } } } } },
    }),
    prisma.match.findMany({
      where: { userBId: userId },
      orderBy: { createdAt: "desc" },
      take: PER_SOURCE_CAP,
      include: { userA: { select: { email: true, profile: { select: { name: true } } } } },
    }),
    prisma.message.findMany({
      where: { senderId: userId },
      orderBy: { createdAt: "desc" },
      take: PER_SOURCE_CAP,
      select: { id: true, createdAt: true, body: true, matchId: true },
    }),
    prisma.report.findMany({
      where: { reporterId: userId },
      orderBy: { createdAt: "desc" },
      take: PER_SOURCE_CAP,
      include: { targetUser: { select: { email: true } } },
    }),
    prisma.report.findMany({
      where: { targetUserId: userId },
      orderBy: { createdAt: "desc" },
      take: PER_SOURCE_CAP,
      include: { reporter: { select: { email: true } } },
    }),
    prisma.block.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: PER_SOURCE_CAP,
      include: { blockedUser: { select: { email: true } } },
    }),
    prisma.block.findMany({
      where: { blockedUserId: userId },
      orderBy: { createdAt: "desc" },
      take: PER_SOURCE_CAP,
      include: { user: { select: { email: true } } },
    }),
    prisma.communityQuestion.findMany({
      where: { authorId: userId },
      orderBy: { createdAt: "desc" },
      take: PER_SOURCE_CAP,
      select: { id: true, createdAt: true, question: true },
    }),
    prisma.communityComment.findMany({
      where: { authorId: userId },
      orderBy: { createdAt: "desc" },
      take: PER_SOURCE_CAP,
      select: { id: true, createdAt: true, body: true },
    }),
    prisma.communityLike.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: PER_SOURCE_CAP,
      select: { id: true, createdAt: true, questionId: true },
    }),
    prisma.adminAuditLog.findMany({
      where: { targetId: userId },
      orderBy: { createdAt: "desc" },
      take: PER_SOURCE_CAP,
    }),
  ]);

  const timeline: TimelineItem[] = [];

  for (const swipe of swipesSent) {
    const name = swipe.toUser.profile?.name ?? swipe.toUser.email;
    timeline.push({
      type: swipe.action === "LIKE" ? "like_sent" : "pass_sent",
      at: swipe.createdAt,
      summary:
        swipe.action === "LIKE"
          ? `Dio like a ${name}${swipe.toUser.isNpc ? " (personaje IA)" : ""}`
          : `Rechazó a ${name}${swipe.toUser.isNpc ? " (personaje IA)" : ""}`,
    });
  }
  for (const swipe of swipesReceived) {
    const name = swipe.fromUser.profile?.name ?? swipe.fromUser.email;
    timeline.push({
      type: swipe.action === "LIKE" ? "like_received" : "pass_received",
      at: swipe.createdAt,
      summary:
        swipe.action === "LIKE"
          ? `Recibió like de ${name}${swipe.fromUser.isNpc ? " (personaje IA)" : ""}`
          : `Fue rechazado por ${name}${swipe.fromUser.isNpc ? " (personaje IA)" : ""}`,
    });
  }
  for (const match of matchesAsA) {
    const name = match.userB.profile?.name ?? match.userB.email;
    timeline.push({ type: "match", at: match.createdAt, summary: `Hizo match con ${name}`, metadata: { status: match.status } });
  }
  for (const match of matchesAsB) {
    const name = match.userA.profile?.name ?? match.userA.email;
    timeline.push({ type: "match", at: match.createdAt, summary: `Hizo match con ${name}`, metadata: { status: match.status } });
  }
  for (const message of messagesSent) {
    timeline.push({
      type: "message_sent",
      at: message.createdAt,
      summary: `Envió un mensaje: "${message.body.slice(0, 80)}${message.body.length > 80 ? "…" : ""}"`,
      metadata: { matchId: message.matchId },
    });
  }
  for (const report of reportsMade) {
    timeline.push({
      type: "report_made",
      at: report.createdAt,
      summary: `Reportó a ${report.targetUser.email}: ${report.reason.slice(0, 100)}`,
      metadata: { status: report.status },
    });
  }
  for (const report of reportsReceived) {
    timeline.push({
      type: "report_received",
      at: report.createdAt,
      summary: `Reportado por ${report.reporter.email}: ${report.reason.slice(0, 100)}`,
      metadata: { status: report.status },
    });
  }
  for (const block of blocksMade) {
    timeline.push({ type: "block_made", at: block.createdAt, summary: `Bloqueó a ${block.blockedUser.email}` });
  }
  for (const block of blocksReceived) {
    timeline.push({ type: "block_received", at: block.createdAt, summary: `Fue bloqueado por ${block.user.email}` });
  }
  for (const question of communityQuestions) {
    timeline.push({
      type: "community_question",
      at: question.createdAt,
      summary: `Publicó en Comunidad: "${question.question.slice(0, 80)}"`,
    });
  }
  for (const comment of communityComments) {
    timeline.push({
      type: "community_comment",
      at: comment.createdAt,
      summary: `Comentó en Comunidad: "${comment.body.slice(0, 80)}"`,
    });
  }
  for (const like of communityLikes) {
    timeline.push({ type: "community_like", at: like.createdAt, summary: "Le dio like a una publicación en Comunidad" });
  }
  for (const entry of auditAsTarget) {
    timeline.push({
      type: "audit_target",
      at: entry.createdAt,
      summary: `Acción de staff: ${entry.action} (por ${entry.actorEmail})`,
      metadata: entry.metadata as Record<string, unknown> | undefined,
    });
  }

  timeline.sort((a, b) => b.at.getTime() - a.at.getTime());

  return {
    counts: {
      swipesSent: swipesSent.length,
      likesSent: swipesSent.filter((s) => s.action === "LIKE").length,
      swipesReceived: swipesReceived.length,
      likesReceived: swipesReceived.filter((s) => s.action === "LIKE").length,
      matches: matchesAsA.length + matchesAsB.length,
      messagesSent: messagesSent.length,
      reportsMade: reportsMade.length,
      reportsReceived: reportsReceived.length,
      blocksMade: blocksMade.length,
      blocksReceived: blocksReceived.length,
      communityQuestions: communityQuestions.length,
      communityComments: communityComments.length,
      communityLikes: communityLikes.length,
    },
    timeline: timeline.slice(0, TIMELINE_CAP),
  };
}
