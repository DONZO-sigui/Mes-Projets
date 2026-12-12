import { describe, expect, it, vi } from "vitest";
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

describe("validation publique de recherche", () => {
  it("refuse des dates invalides avant toute requête PostgreSQL", async () => {
    const { app } = await import("../src/app.js");
    const response = await request(app).get(
      "/api/v1/listings?checkIn=2026-12-23&checkOut=2026-12-20",
    );

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_INPUT");
  }, 10000);

  it("exige une unité lorsque un budget est fourni", async () => {
    const { app } = await import("../src/app.js");
    const response = await request(app).get(
      "/api/v1/listings?minPrice=100000&maxPrice=300000",
    );

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_INPUT");
  });

  it("refuse une locale inconnue", async () => {
    const { app } = await import("../src/app.js");
    const response = await request(app).get("/api/v1/listings?locale=de");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_INPUT");
  });
});
