import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({
  path: new URL("../../../../.env", import.meta.url),
});

const optionalValue = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().optional(),
);

const environmentSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z.string().url(),
    DATABASE_SSL: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
    JWT_SECRET: z.string().min(32),
    CORS_ORIGINS: z.string().min(1),
    TRUST_PROXY: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
    WEB_BASE_URL: z.string().url().default("http://localhost:5173"),
    REDIS_URL: optionalValue,
    SMTP_HOST: optionalValue,
    SMTP_PORT: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.coerce.number().int().min(1).max(65535).optional(),
    ),
    SMTP_USER: optionalValue,
    SMTP_PASSWORD: optionalValue,
    SMTP_FROM: optionalValue,
    S3_ENDPOINT: optionalValue,
    S3_REGION: optionalValue,
    S3_BUCKET: optionalValue,
    S3_ACCESS_KEY_ID: optionalValue,
    S3_SECRET_ACCESS_KEY: optionalValue,
    S3_PUBLIC_BASE_URL: optionalValue,
    S3_FORCE_PATH_STYLE: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  })
  .superRefine((value, context) => {
    const storageValues = [
      value.S3_REGION,
      value.S3_BUCKET,
      value.S3_ACCESS_KEY_ID,
      value.S3_SECRET_ACCESS_KEY,
      value.S3_PUBLIC_BASE_URL,
    ];
    const configuredStorageValues = storageValues.filter(Boolean).length;
    const storageIsPartiallyConfigured = configuredStorageValues > 0 || Boolean(value.S3_ENDPOINT);

    if (storageIsPartiallyConfigured && configuredStorageValues !== storageValues.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Tous les paramètres S3 doivent être fournis ensemble.",
        path: ["S3_BUCKET"],
      });
    }

    if (value.S3_PUBLIC_BASE_URL) {
      try {
        const url = new URL(value.S3_PUBLIC_BASE_URL);
        if (value.NODE_ENV === "production" && url.protocol !== "https:") {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            message: "S3_PUBLIC_BASE_URL doit utiliser HTTPS en production.",
            path: ["S3_PUBLIC_BASE_URL"],
          });
        }
      } catch {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "S3_PUBLIC_BASE_URL doit être une URL valide.",
          path: ["S3_PUBLIC_BASE_URL"],
        });
      }
    }

    if (value.S3_ENDPOINT) {
      try {
        const url = new URL(value.S3_ENDPOINT);
        if (value.NODE_ENV === "production" && url.protocol !== "https:") {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            message: "S3_ENDPOINT doit utiliser HTTPS en production.",
            path: ["S3_ENDPOINT"],
          });
        }
      } catch {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "S3_ENDPOINT doit être une URL valide.",
          path: ["S3_ENDPOINT"],
        });
      }
    }

    if (value.JWT_SECRET.includes("replace-this")) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Remplacez JWT_SECRET par une valeur secrète aléatoire.",
        path: ["JWT_SECRET"],
      });
    }

    if (value.NODE_ENV === "production") {
      if (!value.REDIS_URL) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "REDIS_URL est obligatoire en production.",
          path: ["REDIS_URL"],
        });
      } else {
        try {
          const redisUrl = new URL(value.REDIS_URL);
          if (!["redis:", "rediss:"].includes(redisUrl.protocol)) {
            context.addIssue({
              code: z.ZodIssueCode.custom,
              message: "REDIS_URL doit utiliser le protocole redis:// ou rediss://.",
              path: ["REDIS_URL"],
            });
          }
        } catch {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            message: "REDIS_URL doit être une URL Redis valide.",
            path: ["REDIS_URL"],
          });
        }
      }

      if (new URL(value.WEB_BASE_URL).protocol !== "https:") {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "WEB_BASE_URL doit utiliser HTTPS en production.",
          path: ["WEB_BASE_URL"],
        });
      }

      for (const [key, configured] of [
        ["SMTP_HOST", value.SMTP_HOST],
        ["SMTP_PORT", value.SMTP_PORT],
        ["SMTP_USER", value.SMTP_USER],
        ["SMTP_PASSWORD", value.SMTP_PASSWORD],
        ["SMTP_FROM", value.SMTP_FROM],
      ] as const) {
        if (!configured) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            message: `${key} est obligatoire en production.`,
            path: [key],
          });
        }
      }

      if (value.S3_ACCESS_KEY_ID === "replace-me" || value.S3_SECRET_ACCESS_KEY === "replace-me") {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Les identifiants S3 d'exemple ne peuvent pas être utilisés en production.",
          path: ["S3_ACCESS_KEY_ID"],
        });
      }

      for (const origin of value.CORS_ORIGINS.split(",").map((item) => item.trim())) {
        try {
          if (new URL(origin).protocol !== "https:") {
            context.addIssue({
              code: z.ZodIssueCode.custom,
              message: "Chaque origine CORS de production doit utiliser HTTPS.",
              path: ["CORS_ORIGINS"],
            });
          }
        } catch {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Chaque origine CORS doit être une URL valide.",
            path: ["CORS_ORIGINS"],
          });
        }
      }
    } else {
      const localSmtpHosts = ["127.0.0.1", "localhost", "::1", "mailpit"];
      if (!localSmtpHosts.includes((value.SMTP_HOST ?? "127.0.0.1").toLowerCase())) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "En développement, SMTP doit pointer vers un serveur local de test.",
          path: ["SMTP_HOST"],
        });
      }
      if (value.SMTP_USER || value.SMTP_PASSWORD) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Aucune authentification SMTP réelle n'est autorisée hors production.",
          path: ["SMTP_USER"],
        });
      }
    }

    if (value.NODE_ENV === "production" && !value.DATABASE_SSL) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "DATABASE_SSL=true est obligatoire en production.",
        path: ["DATABASE_SSL"],
      });
    }
  });

export const env = environmentSchema.parse(process.env);
