import "dotenv/config";
import argon2 from "argon2";
import { z } from "zod";
import { pool } from "../db/pool.js";
import { inTransaction } from "../db/transaction.js";

const input = z.object({
  ADMIN_BOOTSTRAP_EMAIL: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  ADMIN_BOOTSTRAP_PASSWORD: z.string().min(12).max(128),
}).parse(process.env);

try {
  const passwordHash = await argon2.hash(input.ADMIN_BOOTSTRAP_PASSWORD, { type: argon2.argon2id });

  const userId = await inTransaction(async (client) => {
    const user = await client.query<{ id: string }>(
      `INSERT INTO users (email, password_hash, status, email_verified_at, preferred_locale)
       VALUES ($1, $2, 'active', now(), 'fr')
       RETURNING id`,
      [input.ADMIN_BOOTSTRAP_EMAIL, passwordHash],
    );
    const id = user.rows[0]?.id;
    if (!id) {
      throw new Error("PostgreSQL n'a pas retourné l'identifiant administrateur.");
    }

    const role = await client.query<{ id: number }>("SELECT id FROM roles WHERE role_key = 'admin'");
    const roleId = role.rows[0]?.id;
    if (roleId === undefined) {
      throw new Error("Le rôle administrateur est absent. Appliquez d'abord la migration et le seed.");
    }

    await client.query("INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2)", [id, roleId]);
    return id;
  });

  console.info(`Compte administrateur créé : ${userId}`);
} finally {
  await pool.end();
}
