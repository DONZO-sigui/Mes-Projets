import "dotenv/config";
import { app } from "./app.js";
import { env } from "./config/env.js";
import { pool } from "./db/pool.js";
import { closeRateLimitRedisConnection } from "./middleware/rate-limit.js";
import { startObjectDeletionWorker } from "./storage/object-deletion-worker.js";

const server = app.listen(env.PORT, () => {
  console.info(`API Visite-GUINEE en écoute sur le port ${env.PORT}.`);
});
const stopObjectDeletionWorker = startObjectDeletionWorker();

function shutdown(signal: string): void {
  console.info(`Arrêt demandé (${signal}).`);
  stopObjectDeletionWorker();
  closeRateLimitRedisConnection();
  server.close(() => {
    void pool.end()
      .then(() => process.exit(0))
      .catch((error: unknown) => {
        console.error("Échec de la fermeture du pool PostgreSQL.", error);
        process.exit(1);
      });
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
