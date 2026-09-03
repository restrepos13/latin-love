import { describe, expect, it } from "vitest";
import {
  extractInterestsFromBio,
  suggestNpcTraits,
  suggestDecorativeBotProfile,
  stripReasoningBlock,
  buildNpcSuggestUserContent,
  clampBirthdateToAgeRange,
} from "./bedrock";

describe("extractInterestsFromBio", () => {
  it("fails open with empty arrays when Bedrock isn't configured (no BEDROCK_MODEL_ID in test env)", async () => {
    const result = await extractInterestsFromBio("Me encanta la fotografía y el senderismo.", [
      "Fotografía",
      "Música",
    ]);
    expect(result).toEqual({ matchedLabels: [], suggestedTags: [] });
  });
});

describe("suggestNpcTraits", () => {
  it("fails open with empty suggestions when Bedrock isn't configured (no BEDROCK_MODEL_ID in test env)", async () => {
    const result = await suggestNpcTraits({
      name: "Valeria",
      archetype: "La Aventurera",
      conversationStyle: {
        replyLength: "medium",
        questionFrequency: 3,
        emojiUsage: 3,
        formality: 3,
        sarcasm: 3,
        spontaneity: 3,
        energy: 3,
        regionalSlang: 3,
        abbreviations: 3,
        jokeFrequency: 3,
        topicInitiative: 3,
      },
      likes: [],
      dislikes: [],
      lifestyle: { workSchedule: "", sleepSchedule: "", daysOff: [], chronotype: "flexible", routines: "" },
      appearance: {
        hair: "",
        height: "",
        style: "",
        tattoos: "",
        piercings: "",
        distinctiveFeatures: "",
        accessories: "",
      },
      mutableTraits: [],
      immutableTraits: [],
      lifeGoals: [],
      fears: [],
      insecurities: [],
      appGoals: [],
      boundaryTopics: [],
      discomfortTriggers: [],
      knowledgeTopics: [],
      definingEvents: [],
      socialCircle: [],
    });
    expect(result).toEqual({ suggestions: {}, inconsistencies: [] });
  });
});

describe("buildNpcSuggestUserContent", () => {
  it("sends just the current date and the draft JSON when there are no freeform notes", () => {
    const draft = { name: "Valeria", likes: [] };
    const content = buildNpcSuggestUserContent(draft, undefined, "2026-09-02");
    expect(content).toContain("2026-09-02");
    expect(content).toContain(JSON.stringify(draft));
  });

  it("sends just the date and draft JSON when freeformNotes is an empty string", () => {
    const draft = { name: "Valeria" };
    const content = buildNpcSuggestUserContent(draft, "", "2026-09-02");
    expect(content).toContain(JSON.stringify(draft));
    expect(content).not.toContain("desarrollador sobre este personaje");
  });

  it("puts the freeform notes in their own labeled section ahead of the draft, not merged into the JSON", () => {
    const draft = { name: "", country: "" };
    const notes = "Se llama María José, tiene 28 años, es diseñadora gráfica en Costa Rica.";
    const content = buildNpcSuggestUserContent(draft, notes, "2026-09-02");

    expect(content).toContain(notes);
    expect(content).toContain(JSON.stringify(draft));
    // Las notas deben aparecer ANTES del JSON del borrador — el prompt le pide
    // al modelo priorizarlas, y el orden en el mensaje refuerza esa prioridad.
    expect(content.indexOf(notes)).toBeLessThan(content.indexOf(JSON.stringify(draft)));
    // Nunca deben quedar embebidas dentro del propio JSON.
    expect(content).not.toContain(JSON.stringify({ ...draft, freeformNotes: notes }));
  });

  it("always includes today's date so the model can compute birthdate from a stated age", () => {
    const content = buildNpcSuggestUserContent({}, "tiene 28 años", "2026-09-02");
    expect(content).toContain("Fecha actual: 2026-09-02");
  });
});

describe("stripReasoningBlock", () => {
  it("strips a well-formed reasoning block and returns the text after it", () => {
    const text = "<reasoning>internal chain of thought here</reasoning>La respuesta real.";
    expect(stripReasoningBlock(text)).toBe("La respuesta real.");
  });

  it("returns the text unchanged when there's no reasoning block", () => {
    expect(stripReasoningBlock("Solo la respuesta, sin razonamiento.")).toBe(
      "Solo la respuesta, sin razonamiento."
    );
  });

  it("returns null when the reasoning block never closes (truncated by max_tokens)", () => {
    const truncated = "<reasoning>el modelo se quedó pensando y nunca llegó a responder";
    expect(stripReasoningBlock(truncated)).toBeNull();
  });

  it("returns null when a closed reasoning block leaves nothing after it", () => {
    const onlyReasoning = "<reasoning>pensó pero no llegó a escribir nada más</reasoning>";
    expect(stripReasoningBlock(onlyReasoning)).toBeNull();
  });
});

describe("clampBirthdateToAgeRange", () => {
  const now = new Date(Date.UTC(2026, 8, 3)); // 2026-09-03 UTC — fijo para que el test no dependa de la zona horaria de quien lo corre

  it("leaves a birthdate untouched when it's already inside the range", () => {
    expect(clampBirthdateToAgeRange("2000-09-03", 18, 40, now)).toBe("2000-09-03");
  });

  it("pushes an under-18 birthdate to exactly the minimum age", () => {
    expect(clampBirthdateToAgeRange("2015-01-01", 18, 40, now)).toBe("2008-09-03");
  });

  it("pushes an over-40 birthdate to exactly the maximum age", () => {
    expect(clampBirthdateToAgeRange("1950-01-01", 18, 40, now)).toBe("1986-09-03");
  });

  it("returns the input unchanged when it isn't a parseable date", () => {
    expect(clampBirthdateToAgeRange("not-a-date", 18, 40, now)).toBe("not-a-date");
  });
});

describe("suggestDecorativeBotProfile", () => {
  it("fails open with an empty suggestion when Bedrock isn't configured (no BEDROCK_MODEL_ID in test env)", async () => {
    const result = await suggestDecorativeBotProfile({ freeformNotes: "una mujer de 25 años en Medellín" });
    expect(result).toEqual({ suggestion: {} });
  });
});
