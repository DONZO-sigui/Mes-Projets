import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import { Router } from "express";
import { SignJWT } from "jose";
import { z } from "zod";
import { env } from "../../config/env.js";
import { enqueueObjectDeletions } from "../../db/object-deletion-outbox.js";
import { inTransaction } from "../../db/transaction.js";
import { pool } from "../../db/pool.js";
import { HttpError } from "../../errors.js";
import { sendVerificationEmail } from "../../email/mailer.js";
import { authenticate, getAuthenticatedUserId } from "../../middleware/authenticate.js";
import { createRateLimiter } from "../../middleware/rate-limit.js";
import { processPendingObjectDeletions } from "../../storage/object-deletion-worker.js";

const phoneSchema = z.string().trim().regex(/^\+[1-9]\d{7,14}$/, "Utilisez un numéro au format international.");

const registerSchema = z
  .object({
    email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
    phone: phoneSchema.optional(),
    password: z.string().min(12).max(128),
    accountType: z.enum(["traveler", "owner"]),
    displayName: z.string().trim().min(2).max(120).optional(),
    preferredLocale: z.enum(["fr", "en"]).default("fr"),
    acceptedPrivacyNotice: z.literal(true),
    privacyNoticeVersion: z.string().trim().min(1).max(40),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.accountType === "owner" && !value.displayName) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Le nom du profil propriétaire est requis.",
        path: ["displayName"],
      });
    }
  });

const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(128),
}).strict();

const resendVerificationSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
}).strict();

const verifyEmailSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
}).strict();

const deleteAccountSchema = z.object({
  password: z.string().min(1).max(128),
}).strict();

const registerRateLimit = createRateLimiter("register", {
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

const loginRateLimit = createRateLimiter("login", {
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

const verifyEmailRateLimit = createRateLimiter("verify-email", {
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

const resendVerificationRateLimit = createRateLimiter("resend-verification", {
  windowMs: 60 * 60 * 1000,
  limit: 3,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

const jwtSecret = new TextEncoder().encode(env.JWT_SECRET);
const emailVerificationTtl = "30 minutes";
const resendWindowSql = "now() - interval '1 hour'";
export const authRouter = Router();

authRouter.post("/register", registerRateLimit, async (request, response) => {
  const input = registerSchema.parse(request.body);
  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });

  const user = await inTransaction(async (client) => {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO users (email, phone, password_hash, status, preferred_locale)
       VALUES ($1, $2, $3, 'unverified', $4)
       RETURNING id`,
      [input.email, input.phone ?? null, passwordHash, input.preferredLocale],
    );
    const userId = inserted.rows[0]?.id;
    if (!userId) {
      throw new Error("PostgreSQL n'a pas retourné l'identifiant du compte créé.");
    }

    const role = await client.query<{ id: number }>(
      "SELECT id FROM roles WHERE role_key = $1",
      [input.accountType],
    );
    const roleId = role.rows[0]?.id;
    if (roleId === undefined) {
      throw new Error("Le rôle demandé n'est pas configuré dans la base.");
    }

    await client.query(
      "INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2)",
      [userId, roleId],
    );

    if (input.accountType === "owner") {
      if (!input.displayName) {
        throw new HttpError(400, "INVALID_INPUT", "Le nom du profil propriétaire est requis.");
      }

      await client.query(
        `INSERT INTO owner_profiles (user_id, display_name)
         VALUES ($1, $2)`,
        [userId, input.displayName],
      );
    }

    await client.query(
      `INSERT INTO user_consent_events (user_id, consent_type, notice_version)
       VALUES ($1, 'privacy_notice', $2)`,
      [userId, input.privacyNoticeVersion],
    );

    const token = await createEmailVerificationToken(client, userId);
    if (!token) {
      throw new HttpError(429, "VERIFICATION_RATE_LIMITED", "Trop de demandes de vérification. Réessayez plus tard.");
    }

    return { id: userId, token };
  });

  await deliverVerificationEmail(input.email, user.token, input.preferredLocale);
  response.status(201).json({ message: "Un lien de vérification a été envoyé à votre adresse e-mail." });
});

authRouter.post("/verify-email", verifyEmailRateLimit, async (request, response) => {
  const { token } = verifyEmailSchema.parse(request.body);
  const tokenHash = createHash("sha256").update(token).digest("hex");

  await inTransaction(async (client) => {
    const result = await client.query<{
      user_id: string;
      expires_at: Date;
      used_at: Date | null;
    }>(
      `SELECT user_id, expires_at, used_at
       FROM email_verification_tokens
       WHERE token_hash = $1
       FOR UPDATE`,
      [tokenHash],
    );
    const verification = result.rows[0];
    if (!verification || verification.used_at || verification.expires_at.getTime() <= Date.now()) {
      throw new HttpError(400, "VERIFICATION_TOKEN_INVALID", "Le lien de vérification est invalide ou expiré.");
    }

    const activated = await client.query(
      `UPDATE users
       SET status = 'active', email_verified_at = now()
       WHERE id = $1 AND status = 'unverified'
       RETURNING id`,
      [verification.user_id],
    );
    if (!activated.rows[0]) {
      throw new HttpError(400, "VERIFICATION_TOKEN_INVALID", "Le lien de vérification est invalide ou expiré.");
    }

    await client.query(
      "UPDATE email_verification_tokens SET used_at = now() WHERE token_hash = $1",
      [tokenHash],
    );
  });

  response.json({ message: "Adresse e-mail vérifiée. Vous pouvez vous connecter." });
});

authRouter.post("/resend-verification", resendVerificationRateLimit, async (request, response) => {
  const input = resendVerificationSchema.parse(request.body);
  const delivery = await inTransaction(async (client) => {
    const result = await client.query<{
      id: string;
      preferred_locale: "fr" | "en";
      status: string;
      email_verified_at: Date | null;
    }>(
      `SELECT id, preferred_locale, status, email_verified_at
       FROM users
       WHERE lower(email) = $1
       FOR UPDATE`,
      [input.email],
    );
    const user = result.rows[0];
    if (!user || user.status !== "unverified" || user.email_verified_at) {
      return null;
    }

    const token = await createEmailVerificationToken(client, user.id);
    return token ? { token, locale: user.preferred_locale } : null;
  });

  if (delivery) {
    await deliverVerificationEmail(input.email, delivery.token, delivery.locale);
  }
  response.json({
    message: "Si cette adresse nécessite une vérification, un nouveau lien a été envoyé.",
  });
});

authRouter.post("/login", loginRateLimit, async (request, response) => {
  const input = loginSchema.parse(request.body);
  const result = await pool.query<{
    id: string;
    password_hash: string | null;
    preferred_locale: "fr" | "en";
    status: string;
    email_verified_at: Date | null;
  }>(
    `SELECT id, password_hash, preferred_locale, status, email_verified_at
     FROM users
     WHERE lower(email) = $1
     LIMIT 1`,
    [input.email],
  );

  const account = result.rows[0];
  if (!account?.password_hash || !(await argon2.verify(account.password_hash, input.password))) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "Identifiants invalides.");
  }
  if (account.status === "unverified" || !account.email_verified_at) {
    throw new HttpError(403, "EMAIL_NOT_VERIFIED", "Vérifiez votre adresse e-mail avant de vous connecter.");
  }
  if (account.status !== "active") {
    throw new HttpError(401, "INVALID_CREDENTIALS", "Identifiants invalides.");
  }

  const roles = await pool.query<{ role_key: string }>(
    `SELECT r.role_key
     FROM user_roles ur
     JOIN roles r ON r.id = ur.role_id
     WHERE ur.user_id = $1
     ORDER BY r.role_key`,
    [account.id],
  );

  const token = await createAccessToken(account.id);
  response.json({
    user: {
      id: account.id,
      roles: roles.rows.map((row) => row.role_key),
      preferredLocale: account.preferred_locale,
    },
    accessToken: token,
    tokenType: "Bearer",
    expiresIn: 900,
  });
});

authRouter.get("/me", authenticate, async (request, response) => {
  if (!request.auth) {
    throw new HttpError(401, "AUTH_REQUIRED", "Authentification requise.");
  }

  const result = await pool.query<{
    id: string;
    email: string | null;
    phone: string | null;
    preferred_locale: "fr" | "en";
    owner_verification_status: string | null;
  }>(
    `SELECT u.id, u.email, u.phone, u.preferred_locale,
            op.verification_status AS owner_verification_status
     FROM users u
     LEFT JOIN owner_profiles op ON op.user_id = u.id
     WHERE u.id = $1`,
    [request.auth.userId],
  );

  const user = result.rows[0];
  if (!user) {
    throw new HttpError(404, "USER_NOT_FOUND", "Compte introuvable.");
  }

  response.json({
    user: {
      id: user.id,
      email: user.email,
      phone: user.phone,
      preferredLocale: user.preferred_locale,
      roles: request.auth.roles,
      ownerVerificationStatus: user.owner_verification_status,
    },
  });
});

authRouter.delete("/me", authenticate, async (request, response) => {
  const userId = getAuthenticatedUserId(request);
  const input = deleteAccountSchema.parse(request.body);

  if (request.auth?.roles.includes("admin")) {
    throw new HttpError(403, "ADMIN_DELETION_REQUIRES_OPERATOR", "Un compte administrateur doit être supprimé par un autre administrateur.");
  }

  const currentUser = await pool.query<{ password_hash: string | null }>(
    "SELECT password_hash FROM users WHERE id = $1 AND status = 'active'",
    [userId],
  );
  const passwordHash = currentUser.rows[0]?.password_hash;
  if (!passwordHash || !(await argon2.verify(passwordHash, input.password))) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "Confirmation du mot de passe invalide.");
  }

  await inTransaction(async (client) => {
    const lockedUser = await client.query<{ id: string }>(
      "SELECT id FROM users WHERE id = $1 AND status = 'active' FOR UPDATE",
      [userId],
    );
    if (!lockedUser.rows[0]) {
      throw new HttpError(409, "ACCOUNT_NOT_ACTIVE", "Le compte n'est plus actif.");
    }

    const storedObjects = await client.query<{ storage_key: string }>(
      `SELECT p.storage_key
       FROM listings l
       JOIN photos p ON p.listing_id = l.id
       WHERE l.owner_id = $1
       UNION ALL
       SELECT pv.storage_key
       FROM listings l
       JOIN photos p ON p.listing_id = l.id
       JOIN photo_variants pv ON pv.photo_id = p.id
       WHERE l.owner_id = $1`,
      [userId],
    );
    await enqueueObjectDeletions(client, storedObjects.rows.map((row) => row.storage_key));

    await client.query("DELETE FROM listings WHERE owner_id = $1", [userId]);
    await client.query(
      `UPDATE owner_profiles
       SET display_name = 'Compte supprimé', internal_notes = NULL
       WHERE user_id = $1`,
      [userId],
    );
    await client.query("DELETE FROM owner_moderation_events WHERE owner_user_id = $1", [userId]);
    await client.query("DELETE FROM user_consent_events WHERE user_id = $1", [userId]);
    await client.query("DELETE FROM user_roles WHERE user_id = $1", [userId]);
    await client.query(
      `UPDATE users
       SET email = NULL, phone = NULL, password_hash = NULL,
           status = 'deleted', deleted_at = now()
       WHERE id = $1`,
      [userId],
    );
  });

  try {
    await processPendingObjectDeletions();
  } catch (error) {
    console.error(JSON.stringify({
      event: "object_deletion_after_account_removal_failed",
      error: error instanceof Error ? error.name : "UnknownError",
    }));
  }

  response.status(204).end();
});

async function createAccessToken(userId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuer("visite-guinee-api")
    .setAudience("visite-guinee")
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(jwtSecret);
}

async function createEmailVerificationToken(
  client: import("pg").PoolClient,
  userId: string,
): Promise<string | null> {
  await client.query(
    `DELETE FROM email_verification_tokens
     WHERE user_id = $1 AND created_at < now() - interval '30 days'`,
    [userId],
  );
  const count = await client.query<{ count: number }>(
    `SELECT count(*)::int AS count
     FROM email_verification_tokens
     WHERE user_id = $1 AND created_at >= ${resendWindowSql}`,
    [userId],
  );
  if ((count.rows[0]?.count ?? 0) >= 3) {
    return null;
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await client.query(
    `UPDATE email_verification_tokens
     SET used_at = now()
     WHERE user_id = $1 AND used_at IS NULL`,
    [userId],
  );
  await client.query(
    `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, now() + interval '30 minutes')`,
    [userId, tokenHash],
  );
  return token;
}

async function deliverVerificationEmail(email: string, token: string, locale: "fr" | "en"): Promise<void> {
  const verificationUrl = new URL("/verify-email", env.WEB_BASE_URL);
  verificationUrl.hash = new URLSearchParams({ token }).toString();
  try {
    await sendVerificationEmail(email, verificationUrl.href, locale);
  } catch (cause) {
    console.error(
      "Échec de l'envoi du courriel de vérification.",
      cause instanceof Error ? cause.name : "UnknownError",
    );
    throw new HttpError(503, "EMAIL_DELIVERY_FAILED", "Le courriel de vérification n'a pas pu être envoyé.");
  }
}
