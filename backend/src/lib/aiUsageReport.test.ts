import { describe, expect, it } from "vitest";
import { bucketByPeriod, dayKey, isoWeekKey, monthKey, semesterKey, yearKey } from "./aiUsageReport";

// Todas las fechas de prueba usan mediodía UTC — el ajuste de -5h del panel
// (Colombia) nunca cruza a otro día calendario desde ahí, así que las
// pruebas verifican la lógica de cada período sin que el ajuste de huso
// horario meta ruido.
const NOON_UTC = (year: number, month: number, day: number) => new Date(Date.UTC(year, month - 1, day, 12, 0, 0));

describe("dayKey", () => {
  it("aplica el ajuste de -5h: medianoche UTC cae en el día calendario anterior en Colombia", () => {
    const midnightUtc = new Date(Date.UTC(2026, 0, 1, 0, 0, 0));
    expect(dayKey(midnightUtc)).toBe("2025-12-31");
  });

  it("mediodía UTC se queda en el mismo día calendario", () => {
    expect(dayKey(NOON_UTC(2026, 8, 15))).toBe("2026-08-15");
  });
});

describe("isoWeekKey", () => {
  // Propiedad definitoria de ISO 8601: el 4 de enero siempre cae en la
  // semana 1 de su año — no depende de en qué día de la semana caiga.
  it("el 4 de enero siempre es semana 01, en varios años distintos", () => {
    expect(isoWeekKey(NOON_UTC(2024, 1, 4))).toBe("2024-W01");
    expect(isoWeekKey(NOON_UTC(2025, 1, 4))).toBe("2025-W01");
    expect(isoWeekKey(NOON_UTC(2026, 1, 4))).toBe("2026-W01");
    expect(isoWeekKey(NOON_UTC(2027, 1, 4))).toBe("2027-W01");
  });

  it("una semana después del 4 de enero es la semana 02", () => {
    expect(isoWeekKey(NOON_UTC(2026, 1, 11))).toBe("2026-W02");
  });
});

describe("monthKey", () => {
  it("formatea año-mes con dos dígitos", () => {
    expect(monthKey(NOON_UTC(2026, 8, 15))).toBe("2026-08");
    expect(monthKey(NOON_UTC(2026, 12, 1))).toBe("2026-12");
  });
});

describe("semesterKey", () => {
  it("enero a junio es S1, julio a diciembre es S2", () => {
    expect(semesterKey(NOON_UTC(2026, 1, 1))).toBe("2026-S1");
    expect(semesterKey(NOON_UTC(2026, 6, 30))).toBe("2026-S1");
    expect(semesterKey(NOON_UTC(2026, 7, 1))).toBe("2026-S2");
    expect(semesterKey(NOON_UTC(2026, 12, 31))).toBe("2026-S2");
  });
});

describe("yearKey", () => {
  it("devuelve el año como string", () => {
    expect(yearKey(NOON_UTC(2026, 8, 15))).toBe("2026");
  });
});

describe("bucketByPeriod", () => {
  it("suma costo y cuenta llamadas por mes, ordenado ascendente", () => {
    const logs = [
      { feature: "a", model: "m", estimatedCostUsd: 1, createdAt: NOON_UTC(2026, 8, 1) },
      { feature: "a", model: "m", estimatedCostUsd: 2, createdAt: NOON_UTC(2026, 8, 15) },
      { feature: "a", model: "m", estimatedCostUsd: 5, createdAt: NOON_UTC(2026, 6, 1) },
    ];
    expect(bucketByPeriod(logs, "month")).toEqual([
      { period: "2026-06", costUsd: 5, calls: 1 },
      { period: "2026-08", costUsd: 3, calls: 2 },
    ]);
  });

  it("devuelve un arreglo vacío sin logs", () => {
    expect(bucketByPeriod([], "year")).toEqual([]);
  });
});
