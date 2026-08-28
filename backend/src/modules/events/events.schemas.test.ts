import { describe, expect, it } from "vitest";
import { eventInputSchema } from "./events.schemas";

const VALID_EVENT = {
  title: "After office para solteros y emprendedores",
  description: "Una noche para conectar en un ambiente relajado.",
  location: "Bogotá",
  startsAt: "2026-09-04T19:00:00.000Z",
};

describe("eventInputSchema", () => {
  it("accepts a valid event and defaults active to true", () => {
    const result = eventInputSchema.parse(VALID_EVENT);
    expect(result.active).toBe(true);
    expect(result.startsAt).toBeInstanceOf(Date);
  });

  it("rejects an empty title", () => {
    const result = eventInputSchema.safeParse({ ...VALID_EVENT, title: "" });
    expect(result.success).toBe(false);
  });

  it("rejects a missing startsAt", () => {
    const { startsAt: _startsAt, ...withoutStartsAt } = VALID_EVENT;
    const result = eventInputSchema.safeParse(withoutStartsAt);
    expect(result.success).toBe(false);
  });

  it("rejects an imageUrl that isn't a valid URL", () => {
    const result = eventInputSchema.safeParse({ ...VALID_EVENT, imageUrl: "not-a-url" });
    expect(result.success).toBe(false);
  });

  it("accepts a valid imageUrl", () => {
    const result = eventInputSchema.safeParse({ ...VALID_EVENT, imageUrl: "https://example.com/event.jpg" });
    expect(result.success).toBe(true);
  });

  it("omitting category, country and capacity still passes (all optional)", () => {
    const result = eventInputSchema.safeParse(VALID_EVENT);
    expect(result.success).toBe(true);
  });

  it("accepts a valid category value", () => {
    const result = eventInputSchema.safeParse({ ...VALID_EVENT, category: "SOLTEROS" });
    expect(result.success).toBe(true);
  });

  it("rejects an invalid category string", () => {
    const result = eventInputSchema.safeParse({ ...VALID_EVENT, category: "NOT_A_CATEGORY" });
    expect(result.success).toBe(false);
  });

  it("accepts a valid country", () => {
    const result = eventInputSchema.safeParse({ ...VALID_EVENT, country: "Colombia" });
    expect(result.success).toBe(true);
  });

  it("accepts a positive integer capacity", () => {
    const result = eventInputSchema.safeParse({ ...VALID_EVENT, capacity: 50 });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.capacity).toBe(50);
  });

  it("rejects a zero or negative capacity", () => {
    expect(eventInputSchema.safeParse({ ...VALID_EVENT, capacity: 0 }).success).toBe(false);
    expect(eventInputSchema.safeParse({ ...VALID_EVENT, capacity: -5 }).success).toBe(false);
  });

  it("rejects a non-integer capacity", () => {
    const result = eventInputSchema.safeParse({ ...VALID_EVENT, capacity: 12.5 });
    expect(result.success).toBe(false);
  });
});
