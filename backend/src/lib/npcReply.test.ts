import { describe, expect, it } from "vitest";
import { generateNpcReply, splitIntoMessageFragments } from "./npcReply";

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

describe("splitIntoMessageFragments", () => {
  it("returns a single fragment when there's no double line break", () => {
    expect(splitIntoMessageFragments("Hola! Cómo estás?")).toEqual(["Hola! Cómo estás?"]);
  });

  it("splits on double (or more) line breaks", () => {
    const text = "Soy diseñadora gráfica.\n\nTrabajo en Medellín con un par de colegas.\n\n¿Y tú?";
    expect(splitIntoMessageFragments(text)).toEqual([
      "Soy diseñadora gráfica.",
      "Trabajo en Medellín con un par de colegas.",
      "¿Y tú?",
    ]);
  });

  it("trims each fragment and drops empty ones", () => {
    const text = "  Hola!  \n\n\n\n  ¿Cómo estás?  ";
    expect(splitIntoMessageFragments(text)).toEqual(["Hola!", "¿Cómo estás?"]);
  });

  it("caps at 4 fragments, folding the rest into the last one", () => {
    const parts = ["uno", "dos", "tres", "cuatro", "cinco", "seis"];
    const result = splitIntoMessageFragments(parts.join("\n\n"));
    expect(result).toEqual(["uno", "dos", "tres", "cuatro cinco seis"]);
  });
});
