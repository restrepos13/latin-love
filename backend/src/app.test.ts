import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "./app";
import { signAccessToken } from "./lib/jwt";

const app = createApp();

function bearerFor(role: "USER" | "ADMIN" | "DEV") {
  return `Bearer ${signAccessToken("fake-user-id", role)}`;
}

describe("GET /health", () => {
  it("responds 200 ok without touching the database", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });
});

describe("POST /auth/register", () => {
  it("rejects an invalid email with 400", async () => {
    const res = await request(app)
      .post("/auth/register")
      .send({ email: "not-an-email", password: "longenough" });

    expect(res.status).toBe(400);
  });

  it("rejects a password shorter than 8 characters with 400", async () => {
    const res = await request(app)
      .post("/auth/register")
      .send({ email: "user@example.com", password: "short1" });

    expect(res.status).toBe(400);
  });
});

describe("GET /admin/reports", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).get("/admin/reports");
    expect(res.status).toBe(401);
  });
});

describe("GET /admin/npcs", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).get("/admin/npcs");
    expect(res.status).toBe(401);
  });

  it("rejects a USER with 403", async () => {
    const res = await request(app).get("/admin/npcs").set("Authorization", bearerFor("USER"));
    expect(res.status).toBe(403);
  });
});

describe("POST /admin/npcs/suggest", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).post("/admin/npcs/suggest").send({});
    expect(res.status).toBe(401);
  });

  it("rejects a USER with 403", async () => {
    const res = await request(app)
      .post("/admin/npcs/suggest")
      .set("Authorization", bearerFor("USER"))
      .send({});
    expect(res.status).toBe(403);
  });

  it("rejects a plain ADMIN with 403 (this route is DEV-only)", async () => {
    const res = await request(app)
      .post("/admin/npcs/suggest")
      .set("Authorization", bearerFor("ADMIN"))
      .send({});
    expect(res.status).toBe(403);
  });

  it("returns 503 for a DEV when Bedrock isn't configured (no BEDROCK_MODEL_ID in test env)", async () => {
    const res = await request(app)
      .post("/admin/npcs/suggest")
      .set("Authorization", bearerFor("DEV"))
      .send({ name: "Valeria" });
    expect(res.status).toBe(503);
  });
});

describe("ADMIN/DEV cannot interact with the app as a participant", () => {
  it("blocks GET /discovery/next for ADMIN and DEV", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app).get("/discovery/next").set("Authorization", bearerFor(role));
      expect(res.status).toBe(403);
    }
  });

  it("blocks POST /swipes for ADMIN and DEV", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app)
        .post("/swipes")
        .set("Authorization", bearerFor(role))
        .send({ toUserId: "someone", action: "LIKE" });
      expect(res.status).toBe(403);
    }
  });

  it("blocks GET /matches for ADMIN and DEV", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app).get("/matches").set("Authorization", bearerFor(role));
      expect(res.status).toBe(403);
    }
  });
});
