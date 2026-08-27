import { describe, expect, it } from "vitest";
import {
  conversationStyleSchema,
  knowledgeTopicSchema,
  lifestyleSchema,
  npcProfileSchema,
  npcSuggestResponseSchema,
} from "./npc.schemas";

const VALID_NPC_BASE = {
  name: "Valeria",
  birthdate: "1998-05-20",
  gender: "FEMALE" as const,
  systemPrompt: "Eres Valeria, una persona real.",
};

describe("conversationStyleSchema", () => {
  it("applies every default when the whole object is omitted", () => {
    const result = conversationStyleSchema.parse(undefined);
    expect(result).toEqual({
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
    });
  });

  it("rejects a level above 5", () => {
    const result = conversationStyleSchema.safeParse({ sarcasm: 6 });
    expect(result.success).toBe(false);
  });

  it("rejects a level below 0", () => {
    const result = conversationStyleSchema.safeParse({ energy: -1 });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid replyLength", () => {
    const result = conversationStyleSchema.safeParse({ replyLength: "huge" });
    expect(result.success).toBe(false);
  });
});

describe("knowledgeTopicSchema", () => {
  it("accepts a valid topic/level pair", () => {
    const result = knowledgeTopicSchema.safeParse({ topic: "Anime", level: 5 });
    expect(result.success).toBe(true);
  });

  it("rejects a level out of range", () => {
    const result = knowledgeTopicSchema.safeParse({ topic: "Finanzas", level: 6 });
    expect(result.success).toBe(false);
  });

  it("rejects an empty topic", () => {
    const result = knowledgeTopicSchema.safeParse({ topic: "", level: 2 });
    expect(result.success).toBe(false);
  });
});

describe("lifestyleSchema", () => {
  it("defaults chronotype to flexible when omitted", () => {
    const result = lifestyleSchema.parse(undefined);
    expect(result.chronotype).toBe("flexible");
  });

  it("rejects an invalid chronotype", () => {
    const result = lifestyleSchema.safeParse({ chronotype: "vampire" });
    expect(result.success).toBe(false);
  });

  it("accepts a fully specified lifestyle", () => {
    const result = lifestyleSchema.safeParse({
      workSchedule: "Lunes a viernes, 8am-5pm",
      sleepSchedule: "11pm-6am",
      daysOff: ["Sábado", "Domingo"],
      chronotype: "night_owl",
      routines: "Corre todas las mañanas",
    });
    expect(result.success).toBe(true);
  });
});

describe("npcProfileSchema — personalización avanzada", () => {
  it("applies empty-array defaults for every new list field when omitted", () => {
    const result = npcProfileSchema.parse(VALID_NPC_BASE);
    expect(result.lifeGoals).toEqual([]);
    expect(result.fears).toEqual([]);
    expect(result.insecurities).toEqual([]);
    expect(result.appGoals).toEqual([]);
    expect(result.boundaryTopics).toEqual([]);
    expect(result.discomfortTriggers).toEqual([]);
    expect(result.mutableTraits).toEqual([]);
    expect(result.immutableTraits).toEqual([]);
    expect(result.likes).toEqual([]);
    expect(result.dislikes).toEqual([]);
    expect(result.knowledgeTopics).toEqual([]);
    expect(result.socialCircle).toEqual([]);
    expect(result.definingEvents).toEqual([]);
    expect(result.conversationStyle.formality).toBe(3);
    expect(result.lifestyle.chronotype).toBe("flexible");
    expect(result.appearance.hair).toBe("");
    expect(result.matchBehavior).toBe("DECORATIVE_REJECT");
  });

  it("accepts an explicit FEATURED_MATCH matchBehavior", () => {
    const result = npcProfileSchema.safeParse({ ...VALID_NPC_BASE, matchBehavior: "FEATURED_MATCH" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.matchBehavior).toBe("FEATURED_MATCH");
  });

  it("rejects an unknown matchBehavior", () => {
    const result = npcProfileSchema.safeParse({ ...VALID_NPC_BASE, matchBehavior: "SOMETHING_ELSE" });
    expect(result.success).toBe(false);
  });

  it("accepts a fully filled-in advanced profile", () => {
    const result = npcProfileSchema.safeParse({
      ...VALID_NPC_BASE,
      intentions: ["RELATIONSHIP"],
      primaryLanguage: "es",
      conversationStyle: { sarcasm: 5, replyLength: "short" },
      likes: [{ category: "Música", detail: "Reggaetón" }],
      dislikes: [{ category: "Ambientes sociales", detail: "Fiestas muy grandes" }],
      knowledgeTopics: [{ topic: "Anime", level: 5 }],
      lifeGoals: ["Viajar"],
      fears: ["Rechazo"],
      insecurities: ["Apariencia"],
      appGoals: ["Pareja estable"],
      boundaryTopics: ["Política"],
      discomfortTriggers: ["Preguntas invasivas"],
      lifestyle: { chronotype: "night_owl" },
      mutableTraits: ["Gustos"],
      immutableTraits: ["Origen"],
      appearance: { hair: "Rizado, castaño" },
      socialCircle: [{ type: "Mejor amiga", name: "Sofía", description: "Se conocen desde la universidad" }],
      definingEvents: [{ title: "Vivió en otro país", description: "Pasó dos años en Corea del Sur" }],
    });
    expect(result.success).toBe(true);
  });

  it("rejects an invalid language code", () => {
    const result = npcProfileSchema.safeParse({ ...VALID_NPC_BASE, primaryLanguage: "xx-not-real" });
    expect(result.success).toBe(false);
  });
});

describe("npcSuggestResponseSchema", () => {
  it("accepts a minimal valid response", () => {
    const result = npcSuggestResponseSchema.safeParse({ suggestions: {}, inconsistencies: [] });
    expect(result.success).toBe(true);
  });

  it("defaults inconsistencies to an empty array when omitted", () => {
    const result = npcSuggestResponseSchema.parse({ suggestions: {} });
    expect(result.inconsistencies).toEqual([]);
  });

  it("rejects a malformed knowledgeTopics suggestion", () => {
    const result = npcSuggestResponseSchema.safeParse({
      suggestions: { knowledgeTopics: [{ topic: "Anime", level: 99 }] },
    });
    expect(result.success).toBe(false);
  });
});
