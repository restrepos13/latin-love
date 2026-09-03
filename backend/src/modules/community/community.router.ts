import { Router } from "express";
import rateLimit from "express-rate-limit";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../lib/asyncHandler";
import { requireAuth } from "../../middleware/requireAuth";
import { requireRole } from "../../middleware/requireRole";
import { HttpError } from "../../middleware/errorHandler";
import { detectViolation } from "../../lib/contentFilter";
import { isUserOnline } from "../../realtime/presence";
import { broadcast } from "../../realtime/socket";
import { toPublicPhotoUrl } from "../profile/storage";
import { trimOldQuestions } from "./community.service";
import { questionInputSchema, commentInputSchema, paginationQuerySchema } from "./community.schemas";

const PAGE_SIZE = 15;
// Sin paginación en v1: un hilo bajo un feed topeado en 75 preguntas (ver
// community.service.ts) no va a acumular tantas respuestas como para
// necesitar páginas; se agrega después si hace falta.
const COMMENTS_LIMIT = 50;

const VIOLATION_MESSAGE: Record<"phone_number" | "banned_word", string> = {
  phone_number: "No se permite compartir números de teléfono ni otras apps de mensajería.",
  banned_word: "El mensaje contiene contenido no permitido.",
};

// Mismo criterio que reportLimiter (safety/reports.router.ts): por usuario
// autenticado, no por IP — sin esto, el tope de retención de 75 preguntas lo
// puede vaciar en segundos un usuario reintentando o haciendo spam.
const createQuestionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req.userId as string) ?? "anonymous",
});

// Más laxo que createQuestionLimiter — comentar no vacía el tope de
// retención de preguntas, solo hace falta evitar spam evidente.
const createCommentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req.userId as string) ?? "anonymous",
});

type AuthorWithProfile = {
  id: string;
  profile: { name: string; country: string | null; city: string | null } | null;
  photos: { url: string }[];
};

async function resolveAuthorPhotoUrl(photos: { url: string }[]): Promise<string | null> {
  const rawPhotoUrl = photos[0]?.url ?? null;
  return rawPhotoUrl ? await toPublicPhotoUrl(rawPhotoUrl) : null;
}

async function toAuthorSummary(user: AuthorWithProfile) {
  return {
    id: user.id,
    name: user.profile?.name ?? null,
    photoUrl: await resolveAuthorPhotoUrl(user.photos),
    country: user.profile?.country ?? null,
    city: user.profile?.city ?? null,
    isOnline: isUserOnline(user.id),
  };
}

async function toCommentAuthorSummary(user: AuthorWithProfile) {
  return {
    id: user.id,
    name: user.profile?.name ?? null,
    photoUrl: await resolveAuthorPhotoUrl(user.photos),
  };
}

const authorInclude = {
  author: { include: { profile: true, photos: { where: { isPrimary: true }, take: 1 } } },
} as const;

// El trim por retención (community.service.ts) borra preguntas viejas en
// segundo plano — alguien con la página abierta desde antes puede intentar
// dar like/guardar/comentar sobre una que ya no existe. Sin este chequeo,
// esas rutas fallarían con una violación de FK (Prisma P2003) que
// asyncHandler reenvía como 500 genérico en vez de un 404 limpio.
async function requireQuestionExists(questionId: string): Promise<void> {
  const question = await prisma.communityQuestion.findUnique({
    where: { id: questionId },
    select: { id: true },
  });
  if (!question) throw new HttpError(404, "Question not found");
}

const router = Router();

router.get(
  "/questions",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const { page } = paginationQuerySchema.parse(req.query);
    const userId = req.userId as string;
    const start = (page - 1) * PAGE_SIZE;

    const [questions, total] = await Promise.all([
      prisma.communityQuestion.findMany({
        orderBy: { createdAt: "desc" },
        skip: start,
        take: PAGE_SIZE,
        include: {
          ...authorInclude,
          _count: { select: { likes: true, comments: true } },
        },
      }),
      prisma.communityQuestion.count(),
    ]);

    const pageIds = questions.map((question) => question.id);
    const [likedRows, savedRows] = await Promise.all([
      prisma.communityLike.findMany({
        where: { userId, questionId: { in: pageIds } },
        select: { questionId: true },
      }),
      prisma.communitySave.findMany({
        where: { userId, questionId: { in: pageIds } },
        select: { questionId: true },
      }),
    ]);
    const likedIds = new Set(likedRows.map((row) => row.questionId));
    const savedIds = new Set(savedRows.map((row) => row.questionId));

    const items = await Promise.all(
      questions.map(async (question) => ({
        id: question.id,
        question: question.question,
        answer: question.answer,
        createdAt: question.createdAt,
        author: await toAuthorSummary(question.author),
        likeCount: question._count.likes,
        commentCount: question._count.comments,
        likedByMe: likedIds.has(question.id),
        savedByMe: savedIds.has(question.id),
        isMine: question.authorId === userId,
      }))
    );

    res.json({ items, total, page, pageSize: PAGE_SIZE, hasMore: start + PAGE_SIZE < total });
  })
);

router.post(
  "/questions",
  requireAuth,
  requireRole("USER"),
  createQuestionLimiter,
  asyncHandler(async (req, res) => {
    const { question, answer } = questionInputSchema.parse(req.body);
    const userId = req.userId as string;

    const questionViolation = await detectViolation(question);
    if (questionViolation) throw new HttpError(400, VIOLATION_MESSAGE[questionViolation]);
    const answerViolation = await detectViolation(answer);
    if (answerViolation) throw new HttpError(400, VIOLATION_MESSAGE[answerViolation]);

    const created = await prisma.communityQuestion.create({
      data: { authorId: userId, question, answer },
      include: authorInclude,
    });

    // Housekeeping, no debe demorar la respuesta al usuario que publicó.
    void trimOldQuestions();

    res.status(201).json({
      id: created.id,
      question: created.question,
      answer: created.answer,
      createdAt: created.createdAt,
      author: await toAuthorSummary(created.author),
      likeCount: 0,
      commentCount: 0,
      likedByMe: false,
      savedByMe: false,
      isMine: true,
    });
  })
);

router.delete(
  "/questions/:id",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const userId = req.userId as string;
    const question = await prisma.communityQuestion.findUnique({ where: { id: req.params.id } });
    if (!question || question.authorId !== userId) {
      throw new HttpError(404, "Question not found");
    }
    await prisma.communityQuestion.delete({ where: { id: question.id } });
    res.status(204).send();
  })
);

router.post(
  "/questions/:id/like",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const questionId = req.params.id;
    const userId = req.userId as string;
    await requireQuestionExists(questionId);

    const existing = await prisma.communityLike.findUnique({
      where: { questionId_userId: { questionId, userId } },
    });
    if (existing) {
      await prisma.communityLike.delete({ where: { id: existing.id } }).catch((err) => {
        if (err.code !== "P2025") throw err;
      });
    } else {
      await prisma.communityLike.create({ data: { questionId, userId } }).catch((err) => {
        if (err.code !== "P2002") throw err;
      });
    }
    const likeCount = await prisma.communityLike.count({ where: { questionId } });
    // A todos, no solo a quien dio like — "likedByMe" es por espectador, así
    // que eso no viaja acá, cada cliente ya sabe el suyo por su propia acción.
    broadcast("community:like", { questionId, likeCount });
    res.json({ liked: !existing, likeCount });
  })
);

router.post(
  "/questions/:id/save",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const questionId = req.params.id;
    const userId = req.userId as string;
    await requireQuestionExists(questionId);

    const existing = await prisma.communitySave.findUnique({
      where: { questionId_userId: { questionId, userId } },
    });
    if (existing) {
      await prisma.communitySave.delete({ where: { id: existing.id } }).catch((err) => {
        if (err.code !== "P2025") throw err;
      });
    } else {
      await prisma.communitySave.create({ data: { questionId, userId } }).catch((err) => {
        if (err.code !== "P2002") throw err;
      });
    }
    res.json({ saved: !existing });
  })
);

router.get(
  "/questions/:id/comments",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const userId = req.userId as string;
    await requireQuestionExists(req.params.id);
    const comments = await prisma.communityComment.findMany({
      where: { questionId: req.params.id },
      orderBy: { createdAt: "asc" },
      take: COMMENTS_LIMIT,
      include: authorInclude,
    });

    const items = await Promise.all(
      comments.map(async (comment) => ({
        id: comment.id,
        body: comment.body,
        createdAt: comment.createdAt,
        author: await toCommentAuthorSummary(comment.author),
        isMine: comment.authorId === userId,
      }))
    );

    res.json({ items });
  })
);

router.post(
  "/questions/:id/comments",
  requireAuth,
  requireRole("USER"),
  createCommentLimiter,
  asyncHandler(async (req, res) => {
    const { body } = commentInputSchema.parse(req.body);
    const userId = req.userId as string;
    const questionId = req.params.id;
    await requireQuestionExists(questionId);

    const violation = await detectViolation(body);
    if (violation) throw new HttpError(400, VIOLATION_MESSAGE[violation]);

    const comment = await prisma.communityComment.create({
      data: { questionId, authorId: userId, body },
      include: authorInclude,
    });

    res.status(201).json({
      id: comment.id,
      body: comment.body,
      createdAt: comment.createdAt,
      author: await toCommentAuthorSummary(comment.author),
      isMine: true,
    });
  })
);

router.delete(
  "/comments/:id",
  requireAuth,
  requireRole("USER"),
  asyncHandler(async (req, res) => {
    const userId = req.userId as string;
    const comment = await prisma.communityComment.findUnique({ where: { id: req.params.id } });
    if (!comment || comment.authorId !== userId) {
      throw new HttpError(404, "Comment not found");
    }
    await prisma.communityComment.delete({ where: { id: comment.id } });
    res.status(204).send();
  })
);

export default router;
