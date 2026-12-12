import { beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";

vi.mock("../src/db/pool.js", () => ({
  pool: {
    query: vi.fn(async () => ({ rows: [] })),
    end: vi.fn(async () => undefined),
  },
}));

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/visite_guinee";
process.env.JWT_SECRET ??= "temporary-test-secret-that-is-long-enough-123";
process.env.CORS_ORIGINS ??= "http://localhost:5173";
process.env.NODE_ENV ??= "test";

let app: import("express").Express;

beforeAll(async () => {
  ({ app } = await import("../src/app.js"));
});

describe("santé HTTP", () => {
  it("répond correctement sur le point de santé actif", async () => {
    const response = await request(app).get("/health/live");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  it("rejette une origine CORS non autorisée", async () => {
    const response = await request(app)
      .get("/health/live")
      .set("Origin", "https://exemple-invalide.test");

    expect(response.status).toBe(403);
  });

  it("retourne une erreur structurée pour une route inexistante", async () => {
    const response = await request(app).get("/api/v1/route-inexistante");

    expect(response.status).toBe(404);
    expect(response.body.error).toMatchObject({
      code: "NOT_FOUND",
    });
  });
});
