import { describe, expect, it } from "vitest";
import { extractInterestsFromBio } from "./bedrock";

describe("extractInterestsFromBio", () => {
  it("fails open with empty arrays when Bedrock isn't configured (no BEDROCK_MODEL_ID in test env)", async () => {
    const result = await extractInterestsFromBio("Me encanta la fotografía y el senderismo.", [
      "Fotografía",
      "Música",
    ]);
    expect(result).toEqual({ matchedLabels: [], suggestedTags: [] });
  });
});
