import "dotenv/config";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { pool } from "./db/pool.js";
import { HttpError } from "./errors.js";
import { errorHandler } from "./middleware/error-handler.js";
import { createRateLimiter } from "./middleware/rate-limit.js";
import { authRouter } from "./modules/auth/router.js";
import { listingsRouter } from "./modules/listings/router.js";
import { ownerRouter } from "./modules/owner/router.js";
import { adminRouter } from "./modules/admin/router.js";

const allowedOrigins = new Set(env.CORS_ORIGINS.split(",").map((origin) => origin.trim()).filter(Boolean));

export const app = express();

app.disable("x-powered-by");
app.set("trust proxy", env.TRUST_PROXY ? 1 : false);
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true);
      return;
    }
    callback(new HttpError(403, "ORIGIN_NOT_ALLOWED", "Origine non autorisée."));
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Authorization", "Content-Type"],
}));
app.use(express.json({ limit: "1mb" }));
app.use(createRateLimiter("global", {
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false,
}));

app.get("/health/live", (_request, response) => {
  response.json({ status: "ok" });
});

app.get("/health/ready", async (_request, response) => {
  try {
    await pool.query("SELECT 1");
    response.json({ status: "ready" });
  } catch (error) {
    console.error("La vérification de disponibilité PostgreSQL a échoué.", error);
    response.status(503).json({ status: "unavailable" });
  }
});

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/listings", listingsRouter);
app.use("/api/v1/owner", ownerRouter);
app.use("/api/v1/admin", adminRouter);

app.use((_request, _response, next) => {
  next(new HttpError(404, "NOT_FOUND", "Route introuvable."));
});

app.use(errorHandler);
