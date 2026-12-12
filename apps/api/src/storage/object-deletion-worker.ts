import { pool } from "../db/pool.js";
import { deleteStoredObjects } from "./object-storage.js";

const retryLimit = 5;

interface PendingDeletion {
  id: number;
  storage_key: string;
  attempt_count: number;
  max_attempts: number;
}

export async function processPendingObjectDeletions(limit = 50): Promise<void> {
  const result = await pool.query<PendingDeletion>(
    `WITH candidates AS (
       SELECT id
       FROM object_deletion_outbox
       WHERE failed_at IS NULL
         AND available_at <= now()
         AND (locked_until IS NULL OR locked_until < now())
       ORDER BY id
       LIMIT $1
       FOR UPDATE SKIP LOCKED
     )
     UPDATE object_deletion_outbox AS outbox
     SET attempt_count = attempt_count + 1,
         locked_until = now() + interval '2 minutes'
     FROM candidates
     WHERE outbox.id = candidates.id
     RETURNING outbox.id, outbox.storage_key, outbox.attempt_count, outbox.max_attempts`,
    [limit],
  );

  for (const deletion of result.rows) {
    try {
      await deleteStoredObjects([deletion.storage_key]);
      await pool.query("DELETE FROM object_deletion_outbox WHERE id = $1", [deletion.id]);
    } catch (error) {
      const exhausted = deletion.attempt_count >= deletion.max_attempts;
      const delaySeconds = Math.min(60 * 2 ** (deletion.attempt_count - 1), 3600);
      const errorName = error instanceof Error ? error.name : "UnknownError";
      await pool.query(
        `UPDATE object_deletion_outbox
         SET locked_until = NULL,
             available_at = CASE WHEN $2 THEN available_at ELSE now() + ($3 * interval '1 second') END,
             failed_at = CASE WHEN $2 THEN now() ELSE NULL END,
             last_error = $4
         WHERE id = $1`,
        [deletion.id, exhausted, delaySeconds, errorName],
      );
      console.error(JSON.stringify({
        event: "object_deletion_failed",
        outboxId: deletion.id,
        attempt: deletion.attempt_count,
        maxAttempts: deletion.max_attempts,
        exhausted,
        error: errorName,
      }));
    }
  }
}

export function startObjectDeletionWorker(intervalMs = 30_000): () => void {
  let running = false;
  const run = async () => {
    if (running) {
      return;
    }
    running = true;
    try {
      await processPendingObjectDeletions();
    } catch (error) {
      console.error(JSON.stringify({
        event: "object_deletion_worker_failed",
        error: error instanceof Error ? error.name : "UnknownError",
      }));
    } finally {
      running = false;
    }
  };

  void run();
  const timer = setInterval(() => void run(), intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
