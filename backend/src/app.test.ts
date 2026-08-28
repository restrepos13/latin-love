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

describe("POST /auth/request-password-reset", () => {
  it("rejects an invalid email with 400", async () => {
    const res = await request(app).post("/auth/request-password-reset").send({ email: "not-an-email" });
    expect(res.status).toBe(400);
  });

  // El caso "cuenta no existe -> 200 genérico" requiere una consulta real a la
  // base de datos (a diferencia de la validación de arriba, que Zod rechaza
  // antes de tocar Prisma) — este proyecto deliberadamente mantiene DATABASE_URL
  // en test apuntando a una base falsa (ver src/test/setupEnv.ts) para que
  // ningún test toque una base real. Ese caso se verifica en vivo en su lugar.
});

describe("POST /auth/reset-password", () => {
  it("rejects a malformed request with 400", async () => {
    const res = await request(app)
      .post("/auth/reset-password")
      .send({ email: "user@example.com", code: "123", password: "short" });
    expect(res.status).toBe(400);
  });
});

describe("POST /auth/accept-terms", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).post("/auth/accept-terms");
    expect(res.status).toBe(401);
  });
});

describe("GET /admin/reports", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).get("/admin/reports");
    expect(res.status).toBe(401);
  });
});

describe("POST /admin/users/:id/unsuspend", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).post("/admin/users/fake-id/unsuspend");
    expect(res.status).toBe(401);
  });

  it("rejects a USER with 403", async () => {
    const res = await request(app)
      .post("/admin/users/fake-id/unsuspend")
      .set("Authorization", bearerFor("USER"));
    expect(res.status).toBe(403);
  });
});

describe("GET /admin/errors", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).get("/admin/errors");
    expect(res.status).toBe(401);
  });

  it("rejects a USER with 403", async () => {
    const res = await request(app).get("/admin/errors").set("Authorization", bearerFor("USER"));
    expect(res.status).toBe(403);
  });

  it("rejects a plain ADMIN with 403 (this route is DEV-only)", async () => {
    const res = await request(app).get("/admin/errors").set("Authorization", bearerFor("ADMIN"));
    expect(res.status).toBe(403);
  });

  // El caso "DEV -> 200 con la lista" requiere una consulta real a la base de
  // datos — se verifica en vivo en su lugar (ver nota en el describe de
  // request-password-reset arriba).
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

describe("DELETE /admin/npcs/:id", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).delete("/admin/npcs/fake-id");
    expect(res.status).toBe(401);
  });

  it("rejects a plain ADMIN with 403 (mutation is DEV-only)", async () => {
    const res = await request(app).delete("/admin/npcs/fake-id").set("Authorization", bearerFor("ADMIN"));
    expect(res.status).toBe(403);
  });
});

describe("POST /admin/npcs/:id/photos", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).post("/admin/npcs/fake-id/photos");
    expect(res.status).toBe(401);
  });

  it("rejects a plain ADMIN with 403 (mutation is DEV-only)", async () => {
    const res = await request(app).post("/admin/npcs/fake-id/photos").set("Authorization", bearerFor("ADMIN"));
    expect(res.status).toBe(403);
  });
});

describe("DELETE /admin/npcs/:id/photos/:photoId", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).delete("/admin/npcs/fake-id/photos/fake-photo-id");
    expect(res.status).toBe(401);
  });

  it("rejects a plain ADMIN with 403 (mutation is DEV-only)", async () => {
    const res = await request(app)
      .delete("/admin/npcs/fake-id/photos/fake-photo-id")
      .set("Authorization", bearerFor("ADMIN"));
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

describe("GET /discovery/cupido-recommendations", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).get("/discovery/cupido-recommendations");
    expect(res.status).toBe(401);
  });

  it("rejects ADMIN/DEV (not participants) with 403", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app)
        .get("/discovery/cupido-recommendations")
        .set("Authorization", bearerFor(role));
      expect(res.status).toBe(403);
    }
  });
});

describe("POST /profile/cupido-affinity", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).post("/profile/cupido-affinity").send({});
    expect(res.status).toBe(401);
  });

  it("rejects ADMIN/DEV (not participants) with 403", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app)
        .post("/profile/cupido-affinity")
        .set("Authorization", bearerFor(role))
        .send({});
      expect(res.status).toBe(403);
    }
  });
});

describe("GET /cupido-ia/flechazo/:matchId", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).get("/cupido-ia/flechazo/fake-match-id");
    expect(res.status).toBe(401);
  });

  it("rejects ADMIN/DEV (not participants) with 403", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app)
        .get("/cupido-ia/flechazo/fake-match-id")
        .set("Authorization", bearerFor(role));
      expect(res.status).toBe(403);
    }
  });
});

describe("GET /cupido-ia/openers/:matchId", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).get("/cupido-ia/openers/fake-match-id");
    expect(res.status).toBe(401);
  });

  it("rejects ADMIN/DEV (not participants) with 403", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app)
        .get("/cupido-ia/openers/fake-match-id")
        .set("Authorization", bearerFor(role));
      expect(res.status).toBe(403);
    }
  });
});

describe("GET /cupido-ia/profile-tips", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).get("/cupido-ia/profile-tips");
    expect(res.status).toBe(401);
  });

  it("rejects ADMIN/DEV (not participants) with 403", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app).get("/cupido-ia/profile-tips").set("Authorization", bearerFor(role));
      expect(res.status).toBe(403);
    }
  });
});

describe("POST /cupido-ia/expand-tip", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).post("/cupido-ia/expand-tip").send({});
    expect(res.status).toBe(401);
  });

  it("rejects ADMIN/DEV (not participants) with 403", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app)
        .post("/cupido-ia/expand-tip")
        .set("Authorization", bearerFor(role))
        .send({});
      expect(res.status).toBe(403);
    }
  });
});

describe("GET /discovery/explore", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).get("/discovery/explore").query({ intention: "RELATIONSHIP" });
    expect(res.status).toBe(401);
  });

  it("rejects ADMIN/DEV (not participants) with 403", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app)
        .get("/discovery/explore")
        .query({ intention: "RELATIONSHIP" })
        .set("Authorization", bearerFor(role));
      expect(res.status).toBe(403);
    }
  });
});

describe("GET /events", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).get("/events");
    expect(res.status).toBe(401);
  });

  it("rejects ADMIN/DEV (not participants) with 403", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app).get("/events").set("Authorization", bearerFor(role));
      expect(res.status).toBe(403);
    }
  });
});

describe("GET /events/next", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).get("/events/next");
    expect(res.status).toBe(401);
  });

  it("rejects ADMIN/DEV (not participants) with 403", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app).get("/events/next").set("Authorization", bearerFor(role));
      expect(res.status).toBe(403);
    }
  });
});

describe("GET /admin/events", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).get("/admin/events");
    expect(res.status).toBe(401);
  });

  it("rejects a USER with 403", async () => {
    const res = await request(app).get("/admin/events").set("Authorization", bearerFor("USER"));
    expect(res.status).toBe(403);
  });
});

describe("POST /admin/events", () => {
  it("rejects a plain ADMIN with 403 (mutation is DEV-only)", async () => {
    const res = await request(app)
      .post("/admin/events")
      .set("Authorization", bearerFor("ADMIN"))
      .send({});
    expect(res.status).toBe(403);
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

  it("blocks GET /matches/:id for ADMIN and DEV", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app).get("/matches/fake-id").set("Authorization", bearerFor(role));
      expect(res.status).toBe(403);
    }
  });
});

describe("GET /matches/:id", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).get("/matches/fake-id");
    expect(res.status).toBe(401);
  });
});

describe("GET /notifications", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).get("/notifications");
    expect(res.status).toBe(401);
  });

  it("rejects ADMIN/DEV with 403 (notifications are a USER-only concept)", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app).get("/notifications").set("Authorization", bearerFor(role));
      expect(res.status).toBe(403);
    }
  });
});

describe("GET /push/vapid-public-key", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).get("/push/vapid-public-key");
    expect(res.status).toBe(401);
  });
});

describe("POST /admin/audit-chat", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).post("/admin/audit-chat").send({ message: "hola" });
    expect(res.status).toBe(401);
  });

  it("rejects a USER with 403", async () => {
    const res = await request(app)
      .post("/admin/audit-chat")
      .set("Authorization", bearerFor("USER"))
      .send({ message: "hola" });
    expect(res.status).toBe(403);
  });

  it("rejects a plain ADMIN with 403 (this route is DEV-only)", async () => {
    const res = await request(app)
      .post("/admin/audit-chat")
      .set("Authorization", bearerFor("ADMIN"))
      .send({ message: "hola" });
    expect(res.status).toBe(403);
  });

  it("returns 503 for a DEV when Bedrock isn't configured (no BEDROCK_MODEL_ID in test env)", async () => {
    const res = await request(app)
      .post("/admin/audit-chat")
      .set("Authorization", bearerFor("DEV"))
      .send({ message: "¿qué ha pasado hoy?" });
    expect(res.status).toBe(503);
  });
});

describe("GET /admin/ai-usage", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).get("/admin/ai-usage");
    expect(res.status).toBe(401);
  });

  it("rejects a plain ADMIN with 403 (this route is DEV-only)", async () => {
    const res = await request(app).get("/admin/ai-usage").set("Authorization", bearerFor("ADMIN"));
    expect(res.status).toBe(403);
  });
});

describe("GET /community/questions", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).get("/community/questions");
    expect(res.status).toBe(401);
  });

  it("rejects ADMIN/DEV (not participants) with 403", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app).get("/community/questions").set("Authorization", bearerFor(role));
      expect(res.status).toBe(403);
    }
  });
});

describe("POST /community/questions", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).post("/community/questions").send({});
    expect(res.status).toBe(401);
  });

  it("rejects ADMIN/DEV (not participants) with 403", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app)
        .post("/community/questions")
        .set("Authorization", bearerFor(role))
        .send({});
      expect(res.status).toBe(403);
    }
  });
});

describe("DELETE /community/questions/:id", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).delete("/community/questions/fake-id");
    expect(res.status).toBe(401);
  });

  it("rejects ADMIN/DEV (not participants) with 403", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app)
        .delete("/community/questions/fake-id")
        .set("Authorization", bearerFor(role));
      expect(res.status).toBe(403);
    }
  });
});

describe("POST /community/questions/:id/like", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).post("/community/questions/fake-id/like");
    expect(res.status).toBe(401);
  });

  it("rejects ADMIN/DEV (not participants) with 403", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app)
        .post("/community/questions/fake-id/like")
        .set("Authorization", bearerFor(role));
      expect(res.status).toBe(403);
    }
  });
});

describe("POST /community/questions/:id/save", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).post("/community/questions/fake-id/save");
    expect(res.status).toBe(401);
  });

  it("rejects ADMIN/DEV (not participants) with 403", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app)
        .post("/community/questions/fake-id/save")
        .set("Authorization", bearerFor(role));
      expect(res.status).toBe(403);
    }
  });
});

describe("GET /community/questions/:id/comments", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).get("/community/questions/fake-id/comments");
    expect(res.status).toBe(401);
  });

  it("rejects ADMIN/DEV (not participants) with 403", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app)
        .get("/community/questions/fake-id/comments")
        .set("Authorization", bearerFor(role));
      expect(res.status).toBe(403);
    }
  });
});

describe("POST /community/questions/:id/comments", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).post("/community/questions/fake-id/comments").send({});
    expect(res.status).toBe(401);
  });

  it("rejects ADMIN/DEV (not participants) with 403", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app)
        .post("/community/questions/fake-id/comments")
        .set("Authorization", bearerFor(role))
        .send({});
      expect(res.status).toBe(403);
    }
  });
});

describe("DELETE /community/comments/:id", () => {
  it("rejects requests without an access token with 401", async () => {
    const res = await request(app).delete("/community/comments/fake-id");
    expect(res.status).toBe(401);
  });

  it("rejects ADMIN/DEV (not participants) with 403", async () => {
    for (const role of ["ADMIN", "DEV"] as const) {
      const res = await request(app)
        .delete("/community/comments/fake-id")
        .set("Authorization", bearerFor(role));
      expect(res.status).toBe(403);
    }
  });
});
