import { describe, expect, it } from "vitest";
import { extractInterestsFromBio, suggestNpcTraits, stripReasoningBlock } from "./bedrock";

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
