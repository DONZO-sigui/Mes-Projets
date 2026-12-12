import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { pool } from "../db/pool.js";

const migrationsDirectory = fileURLToPath(new URL("../../../../database/migrations/", import.meta.url));

try {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        checksum TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    const files = (await readdir(migrationsDirectory))
      .filter((file) => /^\d{3}_[a-z0-9_]+\.sql$/i.test(file))
      .sort();
    const appliedResult = await client.query<{ version: string; checksum: string }>(
      "SELECT version, checksum FROM schema_migrations",
    );
    const applied = new Map(appliedResult.rows.map((row) => [row.version, row.checksum]));

    if (files.length > 0 && !applied.has(files[0].slice(0, 3))) {
      const existingSchema = await client.query<{ users: string | null; listings: string | null; account_status: string | null }>(
        `SELECT to_regclass('public.users') AS users,
                to_regclass('public.listings') AS listings,
                to_regtype('account_status')::text AS account_status`,
      );
      const existing = existingSchema.rows[0];
      if (existing?.users && existing.listings && existing.account_status) {
        const firstFile = files[0];
        const sql = await readFile(new URL(`../../../../database/migrations/${firstFile}`, import.meta.url), "utf8");
        const checksum = createHash("sha256").update(sql).digest("hex");
        await client.query(
          "INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)",
          [firstFile.slice(0, 3), checksum],
        );
        applied.set(firstFile.slice(0, 3), checksum);
        console.info(JSON.stringify({
          event: "database_migration_baselined",
          version: firstFile.slice(0, 3),
        }));
      }
    }

    for (const file of files) {
      const version = file.slice(0, 3);
      const sql = await readFile(new URL(`../../../../database/migrations/${file}`, import.meta.url), "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const previousChecksum = applied.get(version);
      if (previousChecksum) {
        if (previousChecksum !== checksum) {
          throw new Error(`Le checksum de la migration ${version} diffère de celui déjà appliqué.`);
        }
        continue;
      }

      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(
          "INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)",
          [version, checksum],
        );
        await client.query("COMMIT");
        console.info(JSON.stringify({ event: "database_migration_applied", version }));
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    client.release();
  }
} catch (error) {
  console.error(JSON.stringify({
    event: "database_migration_failed",
    error: error instanceof Error ? error.message : "UnknownError",
  }));
  process.exitCode = 1;
} finally {
  await pool.end();
}
