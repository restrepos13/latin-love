import { describe, expect, it } from "vitest";
import { generateNpcReply } from "./npcReply";

const systemPrompt = "Eres Camila, una fisioterapeuta en Medellín.";

describe("generateNpcReply", () => {
  it("never mentions being an AI, model, bot or assistant", async () => {
    const inputs = ["Hola!", "¿Cómo estás?", "Cuéntame de tu día", ""];
    for (const content of inputs) {
      const reply = await generateNpcReply({
        systemPrompt,
        history: [{ role: "user", content }],
      });
      expect(reply.toLowerCase()).not.toMatch(/\b(ia|inteligencia artificial|modelo|bot|asistente)\b/);
      expect(reply.length).toBeGreaterThan(0);
    }
  });

  it("replies warmly to a greeting", async () => {
    const reply = await generateNpcReply({
      systemPrompt,
      history: [{ role: "user", content: "Hola, cómo estás" }],
    });
    expect(reply).toMatch(/hola/i);
  });

  it("acknowledges a question differently from a statement", async () => {
    const toQuestion = await generateNpcReply({
      systemPrompt,
      history: [{ role: "user", content: "¿Te gusta el senderismo?" }],
    });
    const toStatement = await generateNpcReply({
      systemPrompt,
      history: [{ role: "user", content: "Hoy fui a correr en el parque." }],
    });
    expect(toQuestion).not.toBe(toStatement);
  });
});
