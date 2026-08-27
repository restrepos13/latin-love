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
});
