import type { RequestHandler } from "express";
import { jwtVerify } from "jose";
import { env } from "../config/env.js";
import { pool } from "../db/pool.js";
import { HttpError } from "../errors.js";

const jwtSecret = new TextEncoder().encode(env.JWT_SECRET);

export const authenticate: RequestHandler = async (request, _response, next) => {
  const authorization = request.header("authorization");
  const [scheme, token, extra] = authorization?.split(" ") ?? [];

  if (scheme !== "Bearer" || !token || extra) {
    throw new HttpError(401, "AUTH_REQUIRED", "Authentification requise.");
  }

  const { payload } = await jwtVerify(token, jwtSecret, {
    issuer: "visite-guinee-api",
    audience: "visite-guinee",
  });

  if (typeof payload.sub !== "string") {
    throw new HttpError(401, "INVALID_TOKEN", "Jeton invalide.");
  }

  const result = await pool.query<{ id: string; roles: string[] }>(
    `SELECT u.id,
            COALESCE(array_agg(r.role_key) FILTER (WHERE r.role_key IS NOT NULL), ARRAY[]::TEXT[]) AS roles
     FROM users u
     LEFT JOIN user_roles ur ON ur.user_id = u.id
     LEFT JOIN roles r ON r.id = ur.role_id
     WHERE u.id = $1 AND u.status = 'active'
     GROUP BY u.id`,
    [payload.sub],
  );

  const user = result.rows[0];
  if (!user) {
    throw new HttpError(401, "INVALID_TOKEN", "Session invalide ou expirée.");
  }

  request.auth = { userId: user.id, roles: user.roles };
  next();
};

export function requireRole(role: string): RequestHandler {
  return (request, _response, next) => {
    if (!request.auth) {
      return next(new HttpError(401, "AUTH_REQUIRED", "Authentification requise."));
    }

    if (!request.auth.roles.includes(role)) {
      return next(new HttpError(403, "FORBIDDEN", "Accès interdit."));
    }

    next();
  };
}

export function getAuthenticatedUserId(request: Express.Request): string {
  if (!request.auth) {
    throw new HttpError(401, "AUTH_REQUIRED", "Authentification requise.");
  }
  return request.auth.userId;
}
