import { describe, expect, it } from "vitest";
import { normalizeSettingValue, type SettingDefinition } from "./settingsCatalog";

const URL_DEF: SettingDefinition = {
  key: "handoff_endpoint_url",
  type: "url",
  group: "Funciones",
  label: "test",
  description: "test",
  defaultValue: "",
};

describe("normalizeSettingValue — type: url", () => {
  it("accepts an https:// URL", () => {
    expect(normalizeSettingValue(URL_DEF, "https://sara.example.com/webhooks/latin-love")).toBe(
      "https://sara.example.com/webhooks/latin-love"
    );
  });

  it("rejects a plaintext http:// URL to a real host — this carries phone numbers and PII", () => {
    expect(normalizeSettingValue(URL_DEF, "http://sara.example.com/webhook")).toBeNull();
  });

  it("allows http:// only for localhost, for local testing", () => {
    expect(normalizeSettingValue(URL_DEF, "http://localhost:4500")).toBe("http://localhost:4500");
    expect(normalizeSettingValue(URL_DEF, "http://127.0.0.1:4500")).toBe("http://127.0.0.1:4500");
  });

  it("rejects a garbage non-URL string instead of throwing", () => {
    expect(() => normalizeSettingValue(URL_DEF, "not a url at all")).not.toThrow();
    expect(normalizeSettingValue(URL_DEF, "not a url at all")).toBeNull();
  });

  it("still allows clearing it back to empty (disables the feature)", () => {
    expect(normalizeSettingValue(URL_DEF, "")).toBe("");
    expect(normalizeSettingValue(URL_DEF, "   ")).toBe("");
  });

  it("rejects other schemes like ftp:// or javascript:", () => {
    expect(normalizeSettingValue(URL_DEF, "ftp://sara.example.com")).toBeNull();
    expect(normalizeSettingValue(URL_DEF, "javascript:alert(1)")).toBeNull();
  });
});
