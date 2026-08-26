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
