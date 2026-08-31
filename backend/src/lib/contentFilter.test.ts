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

// La excepción del bot maestro. Es un filtro de seguridad: si se abriera de
// más, el personaje podría entregar cualquier número inventado en cualquier
// conversación, que es justo lo que este filtro existe para impedir.
describe("containsPhoneNumber con número permitido", () => {
  const ALLOWED = "3001234567";

  it("permite el número propio del personaje, escrito en cualquier formato", () => {
    expect(containsPhoneNumber("mi numero es 3001234567", ALLOWED)).toBe(false);
    expect(containsPhoneNumber("mi numero es 300 123 4567", ALLOWED)).toBe(false);
    expect(containsPhoneNumber("mi numero es 300-123-4567", ALLOWED)).toBe(false);
    // Con prefijo de país sigue siendo la misma línea.
    expect(containsPhoneNumber("mi numero es +57 300 123 4567", ALLOWED)).toBe(false);
  });

  it("SIGUE bloqueando cualquier otro número aunque haya excepción", () => {
    expect(containsPhoneNumber("llámame al 3009999999", ALLOWED)).toBe(true);
    // Un solo dígito distinto ya no es su número.
    expect(containsPhoneNumber("llámame al 3001234568", ALLOWED)).toBe(true);
  });

  it("bloquea un segundo número aunque el permitido también aparezca", () => {
    expect(containsPhoneNumber("el mío es 3001234567 y el de mi amiga 3115556677", ALLOWED)).toBe(true);
  });

  it("sin excepción se comporta exactamente igual que antes", () => {
    expect(containsPhoneNumber("mi numero es 3001234567")).toBe(true);
    expect(containsPhoneNumber("mi numero es 3001234567", null)).toBe(true);
    expect(containsPhoneNumber("mi numero es 3001234567", "")).toBe(true);
  });
});
