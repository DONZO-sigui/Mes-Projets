import { beforeAll, describe, expect, it } from "vitest";
import express from "express";
import request from "supertest";

process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:5432/visite_guinee";
process.env.JWT_SECRET = "temporary-test-secret-that-is-long-enough-123";
process.env.CORS_ORIGINS = "http://localhost:5173";
process.env.NODE_ENV = "test";
process.env.REDIS_URL = "";

let app: express.Express;

beforeAll(async () => {
  const { createRateLimiter } = await import("../src/middleware/rate-limit.js");
  app = express();
  app.get("/limited", createRateLimiter("test-fallback", {
    windowMs: 60_000,
    limit: 2,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  }), (_request, response) => response.sendStatus(204));
});

describe("repli mémoire de la limitation de requêtes", () => {
  it("applique les limites même sans Redis", async () => {
    expect((await request(app).get("/limited")).status).toBe(204);
    expect((await request(app).get("/limited")).status).toBe(204);
    expect((await request(app).get("/limited")).status).toBe(429);
  });
});
