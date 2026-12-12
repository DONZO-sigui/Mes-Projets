import { Router } from "express";
import { z } from "zod";
import { inTransaction } from "../../db/transaction.js";
import { pool } from "../../db/pool.js";
import { HttpError } from "../../errors.js";
import { authenticate, getAuthenticatedUserId, requireRole } from "../../middleware/authenticate.js";
import {
  acceptedImageTypes,
  createImageUploadIntent,
  deleteStoredObjects,
  optimizeUploadedImage,
} from "../../storage/object-storage.js";

const localizedListingSchema = z.object({
  fr: z.object({ name: z.string().trim().max(200), description: z.string().trim().max(10000) }).strict(),
  en: z.object({ name: z.string().trim().max(200), description: z.string().trim().max(10000) }).strict(),
}).strict();

const accommodationSchema = z.object({
  priceAmount: z.number().min(0).optional(),
  currency: z.string().regex(/^[A-Z]{3}$/).default("GNF"),
  priceUnit: z.enum(["night", "month"]).optional(),
  roomCount: z.number().int().min(0).max(500).optional(),
  bedroomCount: z.number().int().min(0).max(500).optional(),
  guestCapacity: z.number().int().min(1).max(1000).optional(),
  translations: z.object({
    fr: z.object({
      checkInConditions: z.string().trim().max(2000),
      checkOutConditions: z.string().trim().max(2000),
      cancellationConditions: z.string().trim().max(5000),
    }).strict(),
    en: z.object({
      checkInConditions: z.string().trim().max(2000),
      checkOutConditions: z.string().trim().max(2000),
      cancellationConditions: z.string().trim().max(5000),
    }).strict(),
  }).strict(),
}).strict().superRefine((value, context) => {
  if ((value.priceAmount === undefined) !== (value.priceUnit === undefined)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Le prix et son unité doivent être renseignés ensemble.",
      path: ["priceUnit"],
    });
  }
});

const beachSchema = z.object({
  entranceFeeAmount: z.number().min(0).nullable().optional(),
  entranceFeeCurrency: z.string().regex(/^[A-Z]{3}$/).default("GNF"),
  translations: z.object({
    fr: z.object({
      accessDescription: z.string().trim().max(5000),
      onSiteServices: z.string().trim().max(5000),
      safetyInformation: z.string().trim().max(5000),
      bestSeason: z.string().trim().max(1000),
    }).strict(),
    en: z.object({
      accessDescription: z.string().trim().max(5000),
      onSiteServices: z.string().trim().max(5000),
      safetyInformation: z.string().trim().max(5000),
      bestSeason: z.string().trim().max(1000),
    }).strict(),
  }).strict(),
}).strict();

const contactSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("phone"), value: z.string().trim().regex(/^\+[1-9]\d{7,14}$/) }).strict(),
  z.object({ type: z.literal("whatsapp"), value: z.string().trim().regex(/^\+[1-9]\d{7,14}$/) }).strict(),
  z.object({ type: z.literal("email"), value: z.string().trim().email().max(254).transform((value) => value.toLowerCase()) }).strict(),
]);

const commonShape = {
  cityId: z.string().uuid(),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(120),
  neighborhood: z.string().trim().max(160).nullable().optional(),
  streetAddress: z.string().trim().max(300).nullable().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  locationPrecision: z.enum(["exact", "city"]),
  translations: localizedListingSchema,
  contacts: z.array(contactSchema).max(5).default([]),
  amenityCodes: z.array(z.string().regex(/^[a-z0-9_]+$/).max(60)).max(30).default([]),
  contentRightsConfirmed: z.literal(true),
};

const listingInputSchema = z.discriminatedUnion("type", [
  z.object({
    ...commonShape,
    type: z.enum(["hotel", "apartment"]),
    accommodation: accommodationSchema,
  }).strict(),
  z.object({
    ...commonShape,
    type: z.literal("beach"),
    beach: beachSchema,
  }).strict(),
]).superRefine((value, context) => {
  const hasLatitude = value.latitude !== undefined && value.latitude !== null;
  const hasLongitude = value.longitude !== undefined && value.longitude !== null;
  if (hasLatitude !== hasLongitude) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: "La latitude et la longitude doivent être renseignées ensemble.",
      path: ["longitude"],
    });
  }

  if (new Set(value.contacts.map((contact) => contact.type)).size !== value.contacts.length) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Chaque type de contact ne peut apparaître qu'une fois.",
      path: ["contacts"],
    });
  }

  if (new Set(value.amenityCodes).size !== value.amenityCodes.length) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: "La liste des équipements contient des doublons.",
      path: ["amenityCodes"],
    });
  }
});

const uploadIntentSchema = z.object({
  mimeType: z.enum(acceptedImageTypes),
}).strict();

function isValidDate(value: string): boolean {
  const [yearText, monthText, dayText] = value.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

const finalizePhotoSchema = z.object({
  storageKey: z.string().min(1).max(500),
  capturedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidDate),
  altText: z.object({
    fr: z.string().trim().min(1).max(500),
    en: z.string().trim().min(1).max(500),
  }).strict(),
}).strict();

export const ownerRouter = Router();
ownerRouter.use(authenticate, requireRole("owner"));

ownerRouter.get("/listings", async (request, response) => {
  const ownerId = getAuthenticatedUserId(request);
  const result = await pool.query(
    `SELECT l.id, l.slug, l.type, l.status, l.last_updated_at, l.verified_at,
            COALESCE(jsonb_object_agg(lt.locale, jsonb_build_object(
              'name', lt.name,
              'description', lt.description
            )) FILTER (WHERE lt.locale IS NOT NULL), '{}'::JSONB) AS translations
     FROM listings l
     LEFT JOIN listing_translations lt ON lt.listing_id = l.id
     WHERE l.owner_id = $1
     GROUP BY l.id
     ORDER BY l.last_updated_at DESC`,
    [ownerId],
  );
  response.json({ items: result.rows });
});

ownerRouter.get("/listings/:listingId", async (request, response) => {
  const ownerId = getAuthenticatedUserId(request);
  const listingId = z.string().uuid().parse(request.params.listingId);
  const result = await pool.query<{
    id: string;
    cityId: string;
    type: "hotel" | "apartment" | "beach";
    status: string;
    slug: string;
    neighborhood: string | null;
    streetAddress: string | null;
    latitude: number | null;
    longitude: number | null;
    locationPrecision: "exact" | "city";
    photoCount: string;
  }>(
    `SELECT l.id, l.city_id AS "cityId", l.type, l.status, l.slug,
            l.neighborhood, l.street_address AS "streetAddress",
            l.latitude, l.longitude, l.location_precision AS "locationPrecision",
            (SELECT count(*)::TEXT FROM photos p WHERE p.listing_id = l.id AND NOT p.is_placeholder) AS "photoCount"
     FROM listings l
     WHERE l.id = $1 AND l.owner_id = $2`,
    [listingId, ownerId],
  );
  const listing = result.rows[0];
  if (!listing) {
    throw new HttpError(404, "LISTING_NOT_FOUND", "Fiche introuvable.");
  }

  const [
    listingTexts,
    accommodation,
    accommodationTexts,
    beach,
    beachTexts,
    contacts,
    amenities,
  ] = await Promise.all([
    pool.query<{ locale: "fr" | "en"; name: string; description: string }>(
      `SELECT locale, name, description
       FROM listing_translations
       WHERE listing_id = $1`,
      [listingId],
    ),
    pool.query<{
      priceAmount: string | null;
      currency: string;
      priceUnit: "night" | "month" | null;
      roomCount: number | null;
      bedroomCount: number | null;
      guestCapacity: number | null;
    }>(
      `SELECT price_amount AS "priceAmount", currency, price_unit AS "priceUnit",
              room_count AS "roomCount", bedroom_count AS "bedroomCount",
              guest_capacity AS "guestCapacity"
       FROM accommodation_details
       WHERE listing_id = $1`,
      [listingId],
    ),
    pool.query<{
      locale: "fr" | "en";
      checkInConditions: string;
      checkOutConditions: string;
      cancellationConditions: string;
    }>(
      `SELECT adt.locale,
              adt.check_in_conditions AS "checkInConditions",
              adt.check_out_conditions AS "checkOutConditions",
              adt.cancellation_conditions AS "cancellationConditions"
       FROM accommodation_detail_translations adt
       JOIN accommodation_details ad ON ad.id = adt.accommodation_id
       WHERE ad.listing_id = $1`,
      [listingId],
    ),
    pool.query<{ entranceFeeAmount: string | null; entranceFeeCurrency: string }>(
      `SELECT entrance_fee_amount AS "entranceFeeAmount",
              entrance_fee_currency AS "entranceFeeCurrency"
       FROM beach_details
       WHERE listing_id = $1`,
      [listingId],
    ),
    pool.query<{
      locale: "fr" | "en";
      accessDescription: string;
      onSiteServices: string;
      safetyInformation: string;
      bestSeason: string;
    }>(
      `SELECT bt.locale,
              bt.access_description AS "accessDescription",
              bt.on_site_services AS "onSiteServices",
              bt.safety_information AS "safetyInformation",
              bt.best_season AS "bestSeason"
       FROM beach_detail_translations bt
       JOIN beach_details bd ON bd.id = bt.beach_id
       WHERE bd.listing_id = $1`,
      [listingId],
    ),
    pool.query<{ type: "phone" | "whatsapp" | "email"; value: string }>(
      `SELECT contact_type AS type, value
       FROM listing_contacts
       WHERE listing_id = $1
       ORDER BY contact_type`,
      [listingId],
    ),
    pool.query<{ code: string }>(
      `SELECT a.amenity_code AS code
       FROM listing_amenities la
       JOIN amenities a ON a.id = la.amenity_id
       WHERE la.listing_id = $1
       ORDER BY a.amenity_code`,
      [listingId],
    ),
  ]);
  const listingTranslation = (locale: "fr" | "en") => {
    const row = listingTexts.rows.find((item) => item.locale === locale);
    return row ? { name: row.name, description: row.description } : undefined;
  };
  const accommodationTranslation = (locale: "fr" | "en") => {
    const row = accommodationTexts.rows.find((item) => item.locale === locale);
    return row
      ? {
        checkInConditions: row.checkInConditions,
        checkOutConditions: row.checkOutConditions,
        cancellationConditions: row.cancellationConditions,
      }
      : undefined;
  };
  const beachTranslation = (locale: "fr" | "en") => {
    const row = beachTexts.rows.find((item) => item.locale === locale);
    return row
      ? {
        accessDescription: row.accessDescription,
        onSiteServices: row.onSiteServices,
        safetyInformation: row.safetyInformation,
        bestSeason: row.bestSeason,
      }
      : undefined;
  };
  const accommodationRow = accommodation.rows[0];
  const beachRow = beach.rows[0];

  response.json({
    listing: {
      ...listing,
      photoCount: Number(listing.photoCount),
      translations: {
        fr: listingTranslation("fr"),
        en: listingTranslation("en"),
      },
      contacts: contacts.rows,
      amenityCodes: amenities.rows.map(({ code }) => code),
      accommodation: accommodationRow
        ? {
          ...accommodationRow,
          translations: {
            fr: accommodationTranslation("fr"),
            en: accommodationTranslation("en"),
          },
        }
        : null,
      beach: beachRow
        ? {
          ...beachRow,
          translations: {
            fr: beachTranslation("fr"),
            en: beachTranslation("en"),
          },
        }
        : null,
    },
  });
});

ownerRouter.post("/listings", async (request, response) => {
  const ownerId = getAuthenticatedUserId(request);
  const input = listingInputSchema.parse(request.body);

  const listing = await inTransaction(async (client) => {
    const inserted = await client.query<{ id: string; status: string }>(
      `INSERT INTO listings (
         owner_id, city_id, type, slug, neighborhood, street_address,
         latitude, longitude, location_precision, content_rights_confirmed_at, is_demo
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now(), false)
       RETURNING id, status`,
      [
        ownerId,
        input.cityId,
        input.type,
        input.slug,
        input.neighborhood ?? null,
        input.streetAddress ?? null,
        input.latitude ?? null,
        input.longitude ?? null,
        input.locationPrecision,
      ],
    );
    const row = inserted.rows[0];
    if (!row) {
      throw new Error("PostgreSQL n'a pas retourné la fiche créée.");
    }

    await saveListingContent(client, row.id, input);
    return row;
  });

  response.status(201).json({ listing });
});

ownerRouter.put("/listings/:listingId", async (request, response) => {
  const ownerId = getAuthenticatedUserId(request);
  const listingId = z.string().uuid().parse(request.params.listingId);
  const input = listingInputSchema.parse(request.body);

  const listing = await inTransaction(async (client) => {
    const current = await client.query<{ id: string }>(
      "SELECT id FROM listings WHERE id = $1 AND owner_id = $2 FOR UPDATE",
      [listingId, ownerId],
    );
    if (!current.rows[0]) {
      throw new HttpError(404, "LISTING_NOT_FOUND", "Fiche introuvable.");
    }

    await client.query(
      `UPDATE listings
       SET city_id = $3,
           type = $4,
           slug = $5,
           neighborhood = $6,
           street_address = $7,
           latitude = $8,
           longitude = $9,
           location_precision = $10,
           content_rights_confirmed_at = now(),
           status = CASE
             WHEN status = 'published' THEN 'pending_review'::listing_status
             WHEN status = 'rejected' THEN 'draft'::listing_status
             ELSE status
           END,
           verified_at = CASE WHEN status = 'published' THEN NULL ELSE verified_at END,
           verified_by = CASE WHEN status = 'published' THEN NULL ELSE verified_by END
       WHERE id = $1 AND owner_id = $2`,
      [
        listingId,
        ownerId,
        input.cityId,
        input.type,
        input.slug,
        input.neighborhood ?? null,
        input.streetAddress ?? null,
        input.latitude ?? null,
        input.longitude ?? null,
        input.locationPrecision,
      ],
    );

    await saveListingContent(client, listingId, input);
    const updated = await client.query<{ id: string; status: string; last_updated_at: Date }>(
      "SELECT id, status, last_updated_at FROM listings WHERE id = $1",
      [listingId],
    );
    const row = updated.rows[0];
    if (!row) {
      throw new Error("La fiche a disparu pendant sa mise à jour.");
    }
    return row;
  });

  response.json({ listing });
});

ownerRouter.post("/listings/:listingId/submit", async (request, response) => {
  const ownerId = getAuthenticatedUserId(request);
  const listingId = z.string().uuid().parse(request.params.listingId);

  const submitted = await inTransaction(async (client) => {
    const profile = await client.query<{ verification_status: string }>(
      "SELECT verification_status FROM owner_profiles WHERE user_id = $1 FOR UPDATE",
      [ownerId],
    );
    if (profile.rows[0]?.verification_status !== "verified") {
      throw new HttpError(409, "OWNER_NOT_VERIFIED", "Le compte propriétaire doit être validé avant l'envoi d'une fiche.");
    }

    const result = await client.query<{ id: string; status: string }>(
      `UPDATE listings
       SET status = 'pending_review'
       WHERE id = $1 AND owner_id = $2 AND status IN ('draft', 'rejected')
       RETURNING id, status`,
      [listingId, ownerId],
    );
    const listing = result.rows[0];
    if (!listing) {
      throw new HttpError(409, "LISTING_NOT_SUBMITTABLE", "La fiche est introuvable ou ne peut pas être envoyée pour validation.");
    }
    return listing;
  });

  response.json({ listing: submitted });
});

ownerRouter.post("/listings/:listingId/photos/upload-intent", async (request, response) => {
  const ownerId = getAuthenticatedUserId(request);
  const listingId = z.string().uuid().parse(request.params.listingId);
  const { mimeType } = uploadIntentSchema.parse(request.body);
  await assertListingOwnership(listingId, ownerId);
  const intent = await createImageUploadIntent(listingId, mimeType);
  response.status(201).json({ upload: intent });
});

ownerRouter.post("/listings/:listingId/photos", async (request, response) => {
  const ownerId = getAuthenticatedUserId(request);
  const listingId = z.string().uuid().parse(request.params.listingId);
  const input = finalizePhotoSchema.parse(request.body);
  await assertListingOwnership(listingId, ownerId);

  const expectedPrefix = `listings/${listingId}/`;
  if (!input.storageKey.startsWith(expectedPrefix) || input.storageKey.includes("..")) {
    throw new HttpError(400, "INVALID_STORAGE_KEY", "La clé de stockage ne correspond pas à cette fiche.");
  }

  const image = await optimizeUploadedImage(listingId, input.storageKey);
  let photo: {
    id: string;
    storageKey: string;
    width: number;
    height: number;
    variants: typeof image.variants;
  };
  try {
    photo = await inTransaction(async (client) => {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO photos (
           listing_id, storage_key, mime_type, byte_size, width, height, captured_at, is_placeholder
         )
         VALUES ($1, $2, 'image/webp', $3, $4, $5, $6, false)
         RETURNING id`,
        [
          listingId,
          image.storageKey,
          image.byteSize,
          image.width,
          image.height,
          input.capturedAt,
        ],
      );
      const photoId = inserted.rows[0]?.id;
      if (!photoId) {
        throw new Error("PostgreSQL n'a pas retourné la photo créée.");
      }

      await client.query(
        `INSERT INTO photo_translations (photo_id, locale, alt_text)
         VALUES ($1, 'fr', $2), ($1, 'en', $3)`,
        [photoId, input.altText.fr, input.altText.en],
      );

      for (const variant of image.variants) {
        await client.query(
          `INSERT INTO photo_variants (
             photo_id, variant, storage_key, mime_type, byte_size, width, height
           )
           VALUES ($1, $2, $3, 'image/webp', $4, $5, $6)`,
          [
            photoId,
            variant.variant,
            variant.storageKey,
            variant.byteSize,
            variant.width,
            variant.height,
          ],
        );
      }

      return {
        id: photoId,
        storageKey: image.storageKey,
        width: image.width,
        height: image.height,
        variants: image.variants,
      };
    });
  } catch (error) {
    try {
      await deleteStoredObjects([image.storageKey, ...image.variants.map((variant) => variant.storageKey)]);
    } catch (cleanupError) {
      console.error("Échec du nettoyage d'une image après l'échec de sa sauvegarde.", cleanupError);
    }
    throw error;
  }

  response.status(201).json({ photo });
});

async function assertListingOwnership(listingId: string, ownerId: string): Promise<void> {
  const result = await pool.query(
    "SELECT 1 FROM listings WHERE id = $1 AND owner_id = $2",
    [listingId, ownerId],
  );
  if (!result.rows[0]) {
    throw new HttpError(404, "LISTING_NOT_FOUND", "Fiche introuvable.");
  }
}

async function saveListingContent(
  client: import("pg").PoolClient,
  listingId: string,
  input: z.infer<typeof listingInputSchema>,
): Promise<void> {
  for (const locale of ["fr", "en"] as const) {
    const translation = input.translations[locale];
    await client.query(
      `INSERT INTO listing_translations (listing_id, locale, name, description)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (listing_id, locale)
       DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description`,
      [listingId, locale, translation.name, translation.description],
    );
  }

  await client.query("DELETE FROM accommodation_details WHERE listing_id = $1", [listingId]);
  await client.query("DELETE FROM beach_details WHERE listing_id = $1", [listingId]);

  if (input.type === "beach") {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO beach_details (listing_id, entrance_fee_amount, entrance_fee_currency)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [listingId, input.beach.entranceFeeAmount ?? null, input.beach.entranceFeeCurrency],
    );
    const beachId = inserted.rows[0]?.id;
    if (!beachId) {
      throw new Error("PostgreSQL n'a pas retourné la fiche de plage créée.");
    }

    for (const locale of ["fr", "en"] as const) {
      const translation = input.beach.translations[locale];
      await client.query(
        `INSERT INTO beach_detail_translations (
           beach_id, locale, access_description, on_site_services, safety_information, best_season
         )
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          beachId,
          locale,
          translation.accessDescription,
          translation.onSiteServices,
          translation.safetyInformation,
          translation.bestSeason,
        ],
      );
    }
  } else {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO accommodation_details (
         listing_id, price_amount, currency, price_unit,
         room_count, bedroom_count, guest_capacity
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        listingId,
        input.accommodation.priceAmount ?? null,
        input.accommodation.currency,
        input.accommodation.priceUnit ?? null,
        input.accommodation.roomCount ?? null,
        input.accommodation.bedroomCount ?? null,
        input.accommodation.guestCapacity ?? null,
      ],
    );
    const accommodationId = inserted.rows[0]?.id;
    if (!accommodationId) {
      throw new Error("PostgreSQL n'a pas retourné l'hébergement créé.");
    }

    for (const locale of ["fr", "en"] as const) {
      const translation = input.accommodation.translations[locale];
      await client.query(
        `INSERT INTO accommodation_detail_translations (
           accommodation_id, locale, check_in_conditions, check_out_conditions, cancellation_conditions
         )
         VALUES ($1, $2, $3, $4, $5)`,
        [
          accommodationId,
          locale,
          translation.checkInConditions,
          translation.checkOutConditions,
          translation.cancellationConditions,
        ],
      );
    }
  }

  await client.query("DELETE FROM listing_amenities WHERE listing_id = $1", [listingId]);
  if (input.amenityCodes.length > 0) {
    const amenities = await client.query(
      `INSERT INTO listing_amenities (listing_id, amenity_id)
       SELECT $1, a.id
       FROM amenities a
       WHERE a.amenity_code = ANY($2::TEXT[])`,
      [listingId, input.amenityCodes],
    );
    if (amenities.rowCount !== input.amenityCodes.length) {
      throw new HttpError(422, "UNKNOWN_AMENITY", "Un ou plusieurs équipements sont inconnus.");
    }
  }

  await client.query("DELETE FROM listing_contacts WHERE listing_id = $1", [listingId]);
  for (const contact of input.contacts) {
    await client.query(
      `INSERT INTO listing_contacts (listing_id, contact_type, value)
       VALUES ($1, $2, $3)`,
      [listingId, contact.type, contact.value],
    );
  }
}
