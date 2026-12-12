import type { PoolClient } from "pg";
import { pool } from "./pool.js";

export async function inTransaction<T>(operation: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const result = await operation(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Échec du rollback PostgreSQL.", rollbackError);
    }
    throw error;
  } finally {
    client.release();
  }
}
