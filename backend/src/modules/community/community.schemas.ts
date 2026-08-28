import { z } from "zod";

export const questionInputSchema = z.object({
  question: z.string().trim().min(1).max(200),
  answer: z.string().trim().min(1).max(1000),
});
export type QuestionInput = z.infer<typeof questionInputSchema>;

export const commentInputSchema = z.object({
  body: z.string().trim().min(1).max(500),
});
export type CommentInput = z.infer<typeof commentInputSchema>;

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
});
