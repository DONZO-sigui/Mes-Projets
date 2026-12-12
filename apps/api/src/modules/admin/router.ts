import { Router } from "express";
import { z } from "zod";
import { inTransaction } from "../../db/transaction.js";
import { pool } from "../../db/pool.js";
import { HttpError } from "../../errors.js";
import { authenticate, getAuthenticatedUserId, requireRole } from "../../middleware/authenticate.js";

const ownerReviewSchema = z.object({
  status: z.enum(["verified", "rejected", "suspended"]),
  note: z.string().trim().max(2000).optional(),
}).strict();

const listingReviewSchema = z.object({
  action: z.enum(["approve", "reject", "return"]),
  note: z.string().trim().max(2000).optional(),
}).strict();

const editorialRatingSchema = z.object({
  rating: z.number().min(0).max(5),
  rationale: z.string().trim().max(2000).optional(),
}).strict();

const listQuerySchema = z.object({
  status: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
}).strict();

const idSchema = z.string().uuid();

export const adminRouter = Router();
adminRouter.use(authenticate, requireRole("admin"));

adminRouter.get("/owners", async (request, response) => {
  const query = listQuerySchema.parse(request.query);
  const allowedStatuses = ["pending_review", "verified", "rejected", "suspended"];
  if (query.status && !allowedStatuses.includes(query.status)) {
    throw new HttpError(400, "INVALID_STATUS", "Statut de propriétaire invalide.");
  }

  const values: (string | number)[] = [];
  const filters = query.status ? "WHERE op.verification_status = $1" : "";
  if (query.status) {
    values.push(query.status);
  }

  const limitIndex = values.length + 1;
  const offsetIndex = values.length + 2;
  values.push(query.limit, (query.page - 1) * query.limit);

  const result = await pool.query(
    `SELECT op.user_id, op.display_name, op.verification_status, op.created_at, op.reviewed_at,
            u.email, u.phone
     FROM owner_profiles op
     JOIN users u ON u.id = op.user_id
     ${filters}
     ORDER BY op.created_at DESC
     LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    values,
  );
  response.json({ items: result.rows, page: query.page, limit: query.limit });
});

adminRouter.patch("/owners/:ownerId/verification", async (request, response) => {
  const adminId = getAuthenticatedUserId(request);
  const ownerId = idSchema.parse(request.params.ownerId);
  const input = ownerReviewSchema.parse(request.body);

  const owner = await inTransaction(async (client) => {
    const current = await client.query<{ user_id: string }>(
      "SELECT user_id FROM owner_profiles WHERE user_id = $1 FOR UPDATE",
      [ownerId],
    );
    if (!current.rows[0]) {
      throw new HttpError(404, "OWNER_NOT_FOUND", "Profil propriétaire introuvable.");
    }

    const updated = await client.query(
      `UPDATE owner_profiles
       SET verification_status = $2, reviewed_by = $3, reviewed_at = now(), internal_notes = $4
       WHERE user_id = $1
       RETURNING user_id, verification_status, reviewed_at`,
      [ownerId, input.status, adminId, input.note ?? null],
    );

    if (input.status !== "verified") {
      await client.query(
        `UPDATE listings
         SET status = 'pending_review', verified_at = NULL, verified_by = NULL
         WHERE owner_id = $1 AND status = 'published'`,
        [ownerId],
      );
    }

    const action = input.status === "verified" ? "approved" : input.status;
    await client.query(
      `INSERT INTO owner_moderation_events (owner_user_id, admin_id, action, note)
       VALUES ($1, $2, $3, $4)`,
      [ownerId, adminId, action, input.note ?? null],
    );

    return updated.rows[0];
  });

  response.json({ owner });
});

adminRouter.get("/listings", async (request, response) => {
  const query = listQuerySchema.parse(request.query);
  const allowedStatuses = ["draft", "pending_review", "published", "rejected", "archived"];
  if (query.status && !allowedStatuses.includes(query.status)) {
    throw new HttpError(400, "INVALID_STATUS", "Statut de fiche invalide.");
  }

  const values: (string | number)[] = [];
  const filters = query.status ? "WHERE l.status = $1" : "";
  if (query.status) {
    values.push(query.status);
  }

  const limitIndex = values.length + 1;
  const offsetIndex = values.length + 2;
  values.push(query.limit, (query.page - 1) * query.limit);

  const result = await pool.query(
    `SELECT l.id, l.slug, l.type, l.status, l.last_updated_at, l.created_at,
            op.user_id AS owner_id, op.display_name AS owner_name,
            op.verification_status AS owner_verification_status,
            COALESCE(jsonb_object_agg(lt.locale, jsonb_build_object(
              'name', lt.name,
              'description', lt.description
            )) FILTER (WHERE lt.locale IS NOT NULL), '{}'::JSONB) AS translations
     FROM listings l
     JOIN owner_profiles op ON op.user_id = l.owner_id
     LEFT JOIN listing_translations lt ON lt.listing_id = l.id
     ${filters}
     GROUP BY l.id, op.user_id, op.display_name, op.verification_status
     ORDER BY l.last_updated_at DESC
     LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    values,
  );
  response.json({ items: result.rows, page: query.page, limit: query.limit });
});

adminRouter.put("/listings/:listingId/rating", async (request, response) => {
  const adminId = getAuthenticatedUserId(request);
  const listingId = idSchema.parse(request.params.listingId);
  const input = editorialRatingSchema.parse(request.body);

  const rating = await inTransaction(async (client) => {
    const listing = await client.query("SELECT 1 FROM listings WHERE id = $1 FOR UPDATE", [listingId]);
    if (!listing.rows[0]) {
      throw new HttpError(404, "LISTING_NOT_FOUND", "Fiche introuvable.");
    }

    const result = await client.query(
      `INSERT INTO editorial_ratings (listing_id, rating, rated_by, rationale)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (listing_id)
       DO UPDATE SET rating = EXCLUDED.rating,
                     rated_by = EXCLUDED.rated_by,
                     rationale = EXCLUDED.rationale,
                     rated_at = now()
       RETURNING listing_id, rating, rationale, rated_at`,
      [listingId, input.rating, adminId, input.rationale ?? null],
    );
    return result.rows[0];
  });

  response.json({ rating });
});

adminRouter.patch("/listings/:listingId/moderation", async (request, response) => {
  const adminId = getAuthenticatedUserId(request);
  const listingId = idSchema.parse(request.params.listingId);
  const input = listingReviewSchema.parse(request.body);

  const listing = await inTransaction(async (client) => {
    const current = await client.query<{ status: string }>(
      "SELECT status FROM listings WHERE id = $1 FOR UPDATE",
      [listingId],
    );
    if (!current.rows[0]) {
      throw new HttpError(404, "LISTING_NOT_FOUND", "Fiche introuvable.");
    }
    if (current.rows[0].status !== "pending_review") {
      throw new HttpError(409, "LISTING_NOT_PENDING", "Seules les fiches en attente peuvent être modérées.");
    }

    const nextStatus = input.action === "approve"
      ? "published"
      : input.action === "reject"
        ? "rejected"
        : "draft";
    const updated = await client.query(
      `UPDATE listings
       SET status = $2,
           verified_at = CASE WHEN $2 = 'published' THEN now() ELSE NULL END,
           verified_by = CASE WHEN $2 = 'published' THEN $3 ELSE NULL END
       WHERE id = $1
       RETURNING id, status, verified_at, last_updated_at`,
      [listingId, nextStatus, adminId],
    );

    const action = input.action === "approve"
      ? "approved"
      : input.action === "reject"
        ? "rejected"
        : "returned";
    await client.query(
      `INSERT INTO listing_moderation_events (listing_id, admin_id, action, note)
       VALUES ($1, $2, $3, $4)`,
      [listingId, adminId, action, input.note ?? null],
    );

    return updated.rows[0];
  });

  response.json({ listing });
});
