import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "./app";

const app = createApp();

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
