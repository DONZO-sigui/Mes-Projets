import type { PoolClient } from "pg";

export async function enqueueObjectDeletions(
  client: PoolClient,
  storageKeys: string[],
): Promise<void> {
  for (const storageKey of new Set(storageKeys)) {
    await client.query(
      `INSERT INTO object_deletion_outbox (storage_key)
       VALUES ($1)
       ON CONFLICT (storage_key) DO NOTHING`,
      [storageKey],
    );
  }
}
