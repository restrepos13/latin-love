import { describe, expect, it } from "vitest";
import { containsPhoneNumber } from "./contentFilter";

describe("containsPhoneNumber", () => {
  it("detects a plain run of digits", () => {
    expect(containsPhoneNumber("llámame al 3001234567")).toBe(true);
  });

  it("detects numbers separated by spaces, dashes, or parentheses", () => {
    expect(containsPhoneNumber("mi numero es 300 123 4567")).toBe(true);
    expect(containsPhoneNumber("mi numero es 300-123-4567")).toBe(true);
    expect(containsPhoneNumber("mi numero es (300) 123 4567")).toBe(true);
  });

  it("detects numbers separated by commas or slashes", () => {
    expect(containsPhoneNumber("llámame al 301,555,1234")).toBe(true);
    expect(containsPhoneNumber("llámame al 301/555/1234")).toBe(true);
  });

  it("does not flag ordinary short numbers or text with no phone number", () => {
    expect(containsPhoneNumber("nos vemos a las 7")).toBe(false);
    expect(containsPhoneNumber("jajaja me encantó, gracias!")).toBe(false);
  });
});
