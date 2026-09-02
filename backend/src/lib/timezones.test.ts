import { describe, expect, it } from "vitest";
import { COUNTRIES } from "./countries";
import { getHourInCountry } from "./timezones";

describe("getHourInCountry", () => {
  it("resolves every country in the app's country list without throwing and returns a valid hour", () => {
    // Si algún timezone del mapa no existe de verdad, Intl.DateTimeFormat
    // lanza acá mismo — este test es la red que atrapa un typo antes de
    // que llegue a producción.
    for (const country of COUNTRIES) {
      const hour = getHourInCountry(country.name);
      expect(hour).toBeGreaterThanOrEqual(0);
      expect(hour).toBeLessThan(24);
    }
  });

  it("falls back to a default timezone for a missing or unrecognized country", () => {
    expect(() => getHourInCountry(null)).not.toThrow();
    expect(() => getHourInCountry(undefined)).not.toThrow();
    expect(() => getHourInCountry("País Inexistente")).not.toThrow();
  });

  it("gives different local hours for countries in different timezones at the same instant", () => {
    const instant = new Date("2026-01-15T12:00:00.000Z"); // mediodía UTC, sin horario de verano en el hemisferio norte relevante aquí
    expect(getHourInCountry("Costa Rica", instant)).toBe(6); // UTC-6
    expect(getHourInCountry("Colombia", instant)).toBe(7); // UTC-5
    expect(getHourInCountry("España", instant)).toBe(13); // UTC+1 (CET) en enero
    expect(getHourInCountry("Japón", instant)).toBe(21); // UTC+9
  });
});
