import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

const database = vi.hoisted(() => ({
  query: vi.fn(),
  connect: vi.fn(),
  transactionQuery: vi.fn(),
  release: vi.fn(),
}));
const mailer = vi.hoisted(() => ({
  sendVerificationEmail: vi.fn(),
}));

vi.mock("../src/db/pool.js", () => ({
  pool: {
    query: database.query,
    connect: database.connect,
    end: vi.fn(),
  },
}));
vi.mock("argon2", () => ({
  default: {
    hash: vi.fn(async () => "test-password-hash"),
    verify: vi.fn(async (hash: string) => hash === "test-password-hash"),
  },
}));
vi.mock("../src/email/mailer.js", () => mailer);

process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:5432/visite_guinee";
process.env.JWT_SECRET = "temporary-test-secret-that-is-long-enough-123";
process.env.CORS_ORIGINS = "http://localhost:5173";
process.env.NODE_ENV = "test";

const userId = "00000000-0000-4000-8000-000000000003";
let passwordHash = "test-password-hash";
let issuedTokenHash = "";
let tokenExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
let tokenUsedAt: Date | null = null;
let emailVerified = false;
let resendCount = 0;
const { app } = await import("../src/app.js");

function tokenFromMessage(): string {
  const url = mailer.sendVerificationEmail.mock.calls.at(-1)?.[1];
  if (typeof url !== "string") {
    throw new Error("No verification email was sent.");
  }
  return new URLSearchParams(new URL(url).hash.slice(1)).get("token") ?? "";
}

describe("vérification de l'adresse e-mail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    issuedTokenHash = "";
    tokenExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    tokenUsedAt = null;
    emailVerified = false;
    resendCount = 0;
    mailer.sendVerificationEmail.mockResolvedValue(undefined);
    database.query.mockImplementation(async (sql: string) => {
      if (sql.includes("SELECT id, password_hash, preferred_locale, status, email_verified_at")) {
        return {
          rows: [{
            id: userId,
            password_hash: passwordHash,
            preferred_locale: "fr",
            status: emailVerified ? "active" : "unverified",
            email_verified_at: emailVerified ? new Date() : null,
          }],
        };
      }
      if (sql.includes("FROM user_roles")) {
        return { rows: [{ role_key: "traveler" }] };
      }
      return { rows: [] };
    });
    database.transactionQuery.mockImplementation(async (sql: string, values: unknown[] = []) => {
      if (sql.includes("INSERT INTO users")) {
        return { rows: [{ id: userId }] };
      }
      if (sql.includes("SELECT id FROM roles")) {
        return { rows: [{ id: 1 }] };
      }
      if (sql.includes("SELECT count(*)::int AS count")) {
        return { rows: [{ count: resendCount }] };
      }
      if (sql.includes("INSERT INTO email_verification_tokens")) {
        issuedTokenHash = String(values[1]);
        return { rows: [] };
      }
      if (sql.includes("SELECT user_id, expires_at, used_at")) {
        return {
          rows: [{
            user_id: userId,
            expires_at: tokenExpiresAt,
            used_at: tokenUsedAt,
          }],
        };
      }
      if (sql.includes("UPDATE users") && sql.includes("email_verified_at")) {
        emailVerified = true;
        return { rows: [{ id: userId }] };
      }
      if (sql.includes("UPDATE email_verification_tokens SET used_at")) {
        tokenUsedAt = new Date();
        return { rows: [] };
      }
      if (sql.includes("WHERE lower(email) = $1")) {
        return {
          rows: [{
            id: userId,
            preferred_locale: "fr",
            status: emailVerified ? "active" : "unverified",
            email_verified_at: emailVerified ? new Date() : null,
          }],
        };
      }
      return { rows: [] };
    });
    database.connect.mockResolvedValue({
      query: database.transactionQuery,
      release: database.release,
    });
  });

  it("crée un propriétaire non vérifié sans jeton ni accès à la création d'annonce", async () => {
    const response = await request(app).post("/api/v1/auth/register").send({
      email: "voyageur@example.test",
      password: "mot-de-passe-de-test",
      accountType: "owner",
      displayName: "Hôtel de test",
      preferredLocale: "fr",
      acceptedPrivacyNotice: true,
      privacyNoticeVersion: "1.0",
    });

    expect(response.status).toBe(201);
    expect(response.body.accessToken).toBeUndefined();
    expect(database.transactionQuery.mock.calls.some(([sql]) =>
      String(sql).includes("'unverified'"),
    )).toBe(true);
    expect(mailer.sendVerificationEmail).toHaveBeenCalledOnce();
    expect(tokenFromMessage()).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const listing = await request(app).post("/api/v1/owner/listings").send({});
    expect(listing.status).toBe(401);
  });

  it("refuse la connexion tant que l'adresse e-mail n'est pas vérifiée", async () => {
    const response = await request(app).post("/api/v1/auth/login").send({
      email: "voyageur@example.test",
      password: "mot-de-passe-de-test",
    });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("EMAIL_NOT_VERIFIED");
    expect(response.body.accessToken).toBeUndefined();
  });

  it("active le compte après vérification et n'accepte le lien qu'une seule fois", async () => {
    const registration = await request(app).post("/api/v1/auth/register").send({
      email: "voyageur@example.test",
      password: "mot-de-passe-de-test",
      accountType: "traveler",
      preferredLocale: "fr",
      acceptedPrivacyNotice: true,
      privacyNoticeVersion: "1.0",
    });
    expect(registration.status).toBe(201);
    const token = tokenFromMessage();
    expect(issuedTokenHash).toBe(createHash("sha256").update(token).digest("hex"));

    const verification = await request(app).post("/api/v1/auth/verify-email").send({ token });
    expect(verification.status).toBe(200);
    expect(tokenUsedAt).toBeInstanceOf(Date);

    const login = await request(app).post("/api/v1/auth/login").send({
      email: "voyageur@example.test",
      password: "mot-de-passe-de-test",
    });
    expect(login.status).toBe(200);
    expect(login.body.accessToken).toBeTruthy();

    tokenUsedAt = new Date();
    const reused = await request(app).post("/api/v1/auth/verify-email").send({ token });
    expect(reused.status).toBe(400);
    expect(reused.body.error.code).toBe("VERIFICATION_TOKEN_INVALID");
  });

  it("refuse un lien expiré", async () => {
    tokenExpiresAt = new Date(Date.now() - 1);
    const response = await request(app).post("/api/v1/auth/verify-email").send({
      token: "A".repeat(43),
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VERIFICATION_TOKEN_INVALID");
    expect(database.transactionQuery.mock.calls.some(([sql]) =>
      String(sql).includes("UPDATE users"),
    )).toBe(false);
  });

  it("ne renvoie pas plus de trois liens par heure pour un compte", async () => {
    resendCount = 3;
    const response = await request(app).post("/api/v1/auth/resend-verification").send({
      email: "voyageur@example.test",
    });

    expect(response.status).toBe(200);
    expect(mailer.sendVerificationEmail).not.toHaveBeenCalled();
  });
});
