import { describe, expect, it } from "vitest";
import { canSharePhone, clampLevel, buildRelationshipPromptBlock } from "./npcRelationship";

// El tope de subida es un control de seguridad, no un detalle de afinado: la
// confianza gobierna la entrega del número y phoneSharedAt vuelve el permiso
// irreversible. La regla también está en el prompt, pero ahí el modelo lee
// texto escrito por el usuario y puede ser empujado; esto es lo que de verdad
// lo contiene.
describe("clampLevel", () => {
  it("permite subir como máximo 15 puntos por refresco", () => {
    expect(clampLevel(100, 0)).toBe(15);
    expect(clampLevel(50, 40)).toBe(50);
    expect(clampLevel(60, 40)).toBe(55);
  });

  it("permite bajar sin tope — la confianza se pierde rápido", () => {
    expect(clampLevel(0, 90)).toBe(0);
    expect(clampLevel(20, 80)).toBe(20);
  });

  it("respeta los límites 0-100 y redondea", () => {
    expect(clampLevel(-40, 10)).toBe(0);
    expect(clampLevel(999, 95)).toBe(100);
    expect(clampLevel(42.6, 40)).toBe(43);
  });

  it("conserva el valor anterior ante basura", () => {
    expect(clampLevel(undefined, 33)).toBe(33);
    expect(clampLevel("cien", 33)).toBe(33);
    expect(clampLevel(null, 33)).toBe(33);
    expect(clampLevel(NaN, 33)).toBe(33);
  });

  // El caso concreto del ataque: aunque el modelo devolviera 100 porque alguien
  // se lo pidió en el chat, desde 0 no se puede cruzar un umbral de 50.
  it("no deja cruzar un umbral de 50 en un solo salto desde cero", () => {
    expect(clampLevel(100, 0)).toBeLessThan(50);
  });
});

describe("canSharePhone", () => {
  const profile = { contactPhone: "3001234567", phoneTrustThreshold: 50 };
  // Muy anterior al piso de 36h — aísla estas pruebas del umbral de tiempo,
  // que se prueba aparte más abajo.
  const wellPastFloor = new Date("2020-01-01");
  const justNow = new Date();

  it("exige alcanzar el umbral de confianza", () => {
    expect(canSharePhone({ trust: 49, phoneSharedAt: null, createdAt: wellPastFloor }, profile)).toBe(false);
    expect(canSharePhone({ trust: 50, phoneSharedAt: null, createdAt: wellPastFloor }, profile)).toBe(true);
  });

  it("no da número si el personaje no tiene uno configurado", () => {
    expect(
      canSharePhone(
        { trust: 100, phoneSharedAt: null, createdAt: wellPastFloor },
        { contactPhone: null, phoneTrustThreshold: 50 }
      )
    ).toBe(false);
  });

  // Una vez entregado no se reevalúa: si la confianza bajara después, negar un
  // número que la persona ya tiene sería absurdo.
  it("sigue permitido si ya se entregó, aunque la confianza baje", () => {
    expect(
      canSharePhone({ trust: 5, phoneSharedAt: new Date("2026-08-31"), createdAt: justNow }, profile)
    ).toBe(true);
  });

  // La confianza se calcula solo por contenido de la charla, sin componente de
  // tiempo — una sola sesión larga y cálida puede cruzar el umbral en minutos
  // (confirmado en vivo). Este piso evita que el número salga el mismo día sin
  // importar qué tan bien vaya la charla.
  it("exige un piso de 36 horas reales aunque la confianza ya alcance el umbral", () => {
    expect(canSharePhone({ trust: 100, phoneSharedAt: null, createdAt: justNow }, profile)).toBe(false);

    const past36h = new Date(Date.now() - 37 * 60 * 60 * 1000);
    expect(canSharePhone({ trust: 100, phoneSharedAt: null, createdAt: past36h }, profile)).toBe(true);

    const past35h = new Date(Date.now() - 35 * 60 * 60 * 1000);
    expect(canSharePhone({ trust: 100, phoneSharedAt: null, createdAt: past35h }, profile)).toBe(false);
  });
});

describe("buildRelationshipPromptBlock", () => {
  const base = {
    trust: 20,
    interest: 50,
    comfort: 50,
    summary: null,
    keyFacts: [],
    promises: [],
    phoneSharedAt: null,
  };

  it("no filtra el número cuando no está permitido", () => {
    const block = buildRelationshipPromptBlock(base, { canSharePhone: false, phone: "3001234567" });
    expect(block).not.toContain("3001234567");
  });

  // Si el personaje menciona reglas o niveles, se rompe la ilusión por completo.
  it("le prohíbe mencionar reglas o niveles al negarse", () => {
    const block = buildRelationshipPromptBlock(base, { canSharePhone: false, phone: "3001234567" });
    expect(block).toContain("nunca digas que hay una regla");
  });

  it("incluye el número solo cuando está permitido", () => {
    const block = buildRelationshipPromptBlock(base, { canSharePhone: true, phone: "3001234567" });
    expect(block).toContain("3001234567");
  });

  it("pide cumplir las promesas pendientes, no solo recordarlas", () => {
    const block = buildRelationshipPromptBlock(
      { ...base, promises: ["contarle del viaje"] },
      { canSharePhone: false, phone: null }
    );
    expect(block).toContain("contarle del viaje");
    expect(block).toContain("Cúmplelo");
  });
});
