import { describe, expect, it } from "vitest";
import { extractInterestsFromBio, suggestNpcTraits } from "./bedrock";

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
