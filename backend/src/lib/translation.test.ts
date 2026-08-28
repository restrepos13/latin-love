import { describe, expect, it } from "vitest";
import { shouldTranslate, translateText } from "./translation";

describe("shouldTranslate", () => {
  it("does not translate when both share the same language", () => {
    expect(shouldTranslate("es", "es")).toEqual({ translate: false, targetLang: "es" });
    expect(shouldTranslate("en", "en")).toEqual({ translate: false, targetLang: "en" });
  });

  it("translates when languages differ", () => {
    expect(shouldTranslate("en", "es")).toEqual({ translate: true, targetLang: "es" });
    expect(shouldTranslate("es", "fr")).toEqual({ translate: true, targetLang: "fr" });
  });

  it("treats a null language as Spanish on either side", () => {
    expect(shouldTranslate(null, "es")).toEqual({ translate: false, targetLang: "es" });
    expect(shouldTranslate("es", null)).toEqual({ translate: false, targetLang: "es" });
    expect(shouldTranslate(null, "en")).toEqual({ translate: true, targetLang: "en" });
    expect(shouldTranslate("en", null)).toEqual({ translate: true, targetLang: "es" });
  });

  it("treats two unset languages as both Spanish (no translation)", () => {
    expect(shouldTranslate(null, null)).toEqual({ translate: false, targetLang: "es" });
  });
});

describe("translateText", () => {
  it("returns null when Bedrock isn't configured (no BEDROCK_MODEL_ID in test env)", async () => {
    const result = await translateText("Hola, ¿cómo estás?", "en");
    expect(result).toBeNull();
  });
});
