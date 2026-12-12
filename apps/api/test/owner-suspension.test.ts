import { beforeEach, describe, expect, it, vi } from "vitest";
import { SignJWT } from "jose";
import request from "supertest";

const database = vi.hoisted(() => ({
  query: vi.fn(),
  connect: vi.fn(),
  transactionQuery: vi.fn(),
  release: vi.fn(),
}));

vi.mock("../src/db/pool.js", () => ({
  pool: {
    query: database.query,
    connect: database.connect,
    end: vi.fn(),
  },
}));

process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:5432/visite_guinee";
process.env.JWT_SECRET = "temporary-test-secret-that-is-long-enough-123";
process.env.CORS_ORIGINS = "http://localhost:5173";
process.env.NODE_ENV = "test";

const adminId = "00000000-0000-4000-8000-000000000001";
const ownerId = "00000000-0000-4000-8000-000000000002";
const { app } = await import("../src/app.js");
let ownerSuspended = false;

async function adminToken(): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(adminId)
    .setIssuer("visite-guinee-api")
    .setAudience("visite-guinee")
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(new TextEncoder().encode(process.env.JWT_SECRET));
}

describe("suspension du propriétaire", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ownerSuspended = false;
    database.query.mockImplementation(async (sql: string) => {
      if (sql.includes("FROM users u")) {
        return { rows: [{ id: adminId, roles: ["admin"] }] };
      }
      if (sql.includes("SELECT count(*)::TEXT AS total")) {
        return { rows: [{ total: ownerSuspended ? "0" : "1" }] };
      }
      return { rows: [] };
    });
    database.transactionQuery.mockImplementation(async (sql: string, values: unknown[] = []) => {
      if (sql.includes("SELECT user_id FROM owner_profiles")) {
        return { rows: [{ user_id: ownerId }] };
      }
      if (sql.includes("UPDATE owner_profiles")) {
        ownerSuspended = values[1] !== "verified";
        return { rows: [{ user_id: ownerId, verification_status: "suspended" }] };
      }
      return { rows: [] };
    });
    database.connect.mockResolvedValue({
      query: database.transactionQuery,
      release: database.release,
    });
  });

  it("retire les fiches publiées dans la transaction de suspension", async () => {
    const response = await request(app)
      .patch(`/api/v1/admin/owners/${ownerId}/verification`)
      .set("Authorization", `Bearer ${await adminToken()}`)
      .send({ status: "suspended", note: "Vérification requise" });

    expect(response.status).toBe(200);
    const listingUpdate = database.transactionQuery.mock.calls.find(([sql]) =>
      String(sql).includes("UPDATE listings"));
    expect(listingUpdate?.[0]).toContain("SET status = 'pending_review'");
    expect(listingUpdate?.[0]).toContain("status = 'published'");
    expect(listingUpdate?.[1]).toEqual([ownerId]);
    expect(database.transactionQuery.mock.calls.at(-1)?.[0]).toBe("COMMIT");
  });

  it("ne republie pas automatiquement les fiches lors de la réactivation", async () => {
    const response = await request(app)
      .patch(`/api/v1/admin/owners/${ownerId}/verification`)
      .set("Authorization", `Bearer ${await adminToken()}`)
      .send({ status: "verified" });

    expect(response.status).toBe(200);
    expect(database.transactionQuery.mock.calls.some(([sql]) =>
      String(sql).includes("UPDATE listings"),
    )).toBe(false);
  });

  it("n'exclut de la publication que les propriétaires vérifiés", async () => {
    const suspension = await request(app)
      .patch(`/api/v1/admin/owners/${ownerId}/verification`)
      .set("Authorization", `Bearer ${await adminToken()}`)
      .send({ status: "suspended" });
    const search = await request(app)
      .get("/api/v1/listings?locale=fr");
    const detail = await request(app)
      .get("/api/v1/listings/lieu-suspendu?locale=fr");

    expect(suspension.status).toBe(200);
    expect(search.status).toBe(200);
    expect(search.body.pagination.total).toBe(0);
    expect(detail.status).toBe(404);
    expect(detail.body.error.code).toBe("LISTING_NOT_FOUND");
    const publicQueries = database.query.mock.calls
      .map(([sql]) => String(sql))
      .filter((sql) => sql.includes("FROM listings l"));
    expect(publicQueries).toHaveLength(3);
    expect(publicQueries.every((sql) =>
      sql.includes("owner_profiles") && sql.includes("verification_status = 'verified'"),
    )).toBe(true);
  });
});
