import { describe, expect, it } from "vitest";
import { questionInputSchema, commentInputSchema, paginationQuerySchema } from "./community.schemas";

describe("questionInputSchema", () => {
  it("accepts a valid question and trims both fields", () => {
    const result = questionInputSchema.parse({ question: "  ¿Cómo saber si le gusto?  ", answer: "  Preguntándole directamente.  " });
    expect(result.question).toBe("¿Cómo saber si le gusto?");
    expect(result.answer).toBe("Preguntándole directamente.");
  });

  it("rejects an empty question", () => {
    const result = questionInputSchema.safeParse({ question: "", answer: "Una respuesta válida." });
    expect(result.success).toBe(false);
  });

  it("rejects an empty answer", () => {
    const result = questionInputSchema.safeParse({ question: "¿Alguna pregunta?", answer: "" });
    expect(result.success).toBe(false);
  });

  it("rejects a question longer than 200 characters", () => {
    const result = questionInputSchema.safeParse({ question: "a".repeat(201), answer: "Respuesta válida." });
    expect(result.success).toBe(false);
  });

  it("accepts a question at exactly 200 characters", () => {
    const result = questionInputSchema.safeParse({ question: "a".repeat(200), answer: "Respuesta válida." });
    expect(result.success).toBe(true);
  });

  it("rejects an answer longer than 1000 characters", () => {
    const result = questionInputSchema.safeParse({ question: "¿Pregunta?", answer: "a".repeat(1001) });
    expect(result.success).toBe(false);
  });

  it("accepts an answer at exactly 1000 characters", () => {
    const result = questionInputSchema.safeParse({ question: "¿Pregunta?", answer: "a".repeat(1000) });
    expect(result.success).toBe(true);
  });

  it("rejects a question that is only whitespace (trims to empty)", () => {
    const result = questionInputSchema.safeParse({ question: "    ", answer: "Respuesta válida." });
    expect(result.success).toBe(false);
  });
});

describe("commentInputSchema", () => {
  it("accepts a valid comment and trims it", () => {
    const result = commentInputSchema.parse({ body: "  Totalmente de acuerdo.  " });
    expect(result.body).toBe("Totalmente de acuerdo.");
  });

  it("rejects an empty body", () => {
    const result = commentInputSchema.safeParse({ body: "" });
    expect(result.success).toBe(false);
  });

  it("rejects a body that is only whitespace (trims to empty)", () => {
    const result = commentInputSchema.safeParse({ body: "   " });
    expect(result.success).toBe(false);
  });

  it("rejects a body longer than 500 characters", () => {
    const result = commentInputSchema.safeParse({ body: "a".repeat(501) });
    expect(result.success).toBe(false);
  });

  it("accepts a body at exactly 500 characters", () => {
    const result = commentInputSchema.safeParse({ body: "a".repeat(500) });
    expect(result.success).toBe(true);
  });
});

describe("paginationQuerySchema", () => {
  it("defaults page to 1 when omitted", () => {
    const result = paginationQuerySchema.parse({});
    expect(result.page).toBe(1);
  });

  it("coerces a string page to a number", () => {
    const result = paginationQuerySchema.parse({ page: "3" });
    expect(result.page).toBe(3);
  });

  it("rejects a page of 0", () => {
    const result = paginationQuerySchema.safeParse({ page: "0" });
    expect(result.success).toBe(false);
  });

  it("rejects a non-integer page", () => {
    const result = paginationQuerySchema.safeParse({ page: "1.5" });
    expect(result.success).toBe(false);
  });
});
