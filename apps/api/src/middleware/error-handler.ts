import type { ErrorRequestHandler } from "express";
import { errors as joseErrors } from "jose";
import { ZodError } from "zod";
import { HttpError } from "../errors.js";

interface PostgreSqlError extends Error {
  code?: string;
}

export const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
  if (error instanceof HttpError) {
    response.status(error.status).json({ error: { code: error.code, message: error.message } });
    return;
  }

  if (error instanceof ZodError) {
    response.status(400).json({
      error: {
        code: "INVALID_INPUT",
        message: "Les données envoyées sont invalides.",
        details: error.issues.map(({ path, message }) => ({ path: path.join("."), message })),
      },
    });
    return;
  }

  if (error instanceof joseErrors.JOSEError) {
    response.status(401).json({ error: { code: "INVALID_TOKEN", message: "Jeton invalide ou expiré." } });
    return;
  }

  if (isPostgreSqlError(error)) {
    if (error.code === "23505") {
      response.status(409).json({ error: { code: "CONFLICT", message: "Cette donnée existe déjà." } });
      return;
    }

    if (error.code === "23503" || error.code === "23514" || error.code === "22P02" || error.code === "P0001") {
      response.status(422).json({ error: { code: "DATA_CONSTRAINT", message: "La demande ne respecte pas les règles de données." } });
      return;
    }
  }

  console.error("Erreur API non traitée.", error);
  response.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Une erreur interne est survenue." } });
};

function isPostgreSqlError(error: unknown): error is PostgreSqlError {
  return error instanceof Error && "code" in error && typeof error.code === "string";
}
