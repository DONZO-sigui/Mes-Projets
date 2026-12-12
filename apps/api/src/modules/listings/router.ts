import { Router } from "express";
import { z } from "zod";
import { pool } from "../../db/pool.js";
import { HttpError } from "../../errors.js";
import { getPublicMediaUrl } from "../../storage/object-storage.js";

const slugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(120);
const localeSchema = z.enum(["fr", "en"]).default("fr");

function isCalendarDate(value: string): boolean {
  const [yearText, monthText, dayText] = value.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isCalendarDate);
const amenityQuerySchema = z.preprocess(
  (value) => {
    if (typeof value === "string") {
      return value.split(",").map((item) => item.trim()).filter(Boolean);
    }
    return value;
  },
  z.array(z.string().regex(/^[a-z0-9_]+$/).max(60)).max(20).optional(),
);

const searchSchema = z
  .object({
    locale: localeSchema,
    region: slugSchema.optional(),
    city: slugSchema.optional(),
    type: z.enum(["hotel", "apartment", "beach"]).optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    priceUnit: z.enum(["night", "month"]).optional(),
    minRating: z.coerce.number().min(0).max(5).optional(),
    amenities: amenityQuerySchema,
    checkIn: dateSchema.optional(),
    checkOut: dateSchema.optional(),
    sort: z.enum(["recommended", "price_asc", "price_desc", "updated_desc"]).default("recommended"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict()
  .superRefine((query, context) => {
    if (query.minPrice !== undefined && query.maxPrice !== undefined && query.minPrice > query.maxPrice) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Le prix minimum ne peut pas dépasser le prix maximum.",
        path: ["minPrice"],
      });
    }

    if ((query.minPrice !== undefined || query.maxPrice !== undefined) && !query.priceUnit) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Précisez si le budget concerne un tarif par nuit ou par mois.",
        path: ["priceUnit"],
      });
    }

    if (Boolean(query.checkIn) !== Boolean(query.checkOut)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Les deux dates doivent être renseignées ensemble.",
        path: ["checkOut"],
      });
    }

    if (query.checkIn && query.checkOut && query.checkOut <= query.checkIn) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "La date de départ doit être postérieure à la date d'arrivée.",
        path: ["checkOut"],
      });
    }
  });

const detailQuerySchema = z.object({ locale: localeSchema }).strict();
const metadataQuerySchema = z.object({ locale: localeSchema }).strict();
type SearchQuery = z.infer<typeof searchSchema>;
type SearchParameter = string | number | string[] | null;

interface PhotoVariant {
  kind: string;
  storageKey: string;
  mimeType: string;
  width: number;
  height: number;
}

interface PhotoMedia {
  storageKey: string;
  mimeType: string;
  altText: string;
  variants: PhotoVariant[];
}

interface ListingCardRow {
  id: string;
  slug: string;
  type: string;
  name: string;
  description: string;
  neighborhood: string | null;
  latitude: number | null;
  longitude: number | null;
  location_precision: string;
  city: string;
  region: string;
  price_amount: string | null;
  currency: string | null;
  price_unit: string | null;
  entrance_fee_amount: string | null;
  entrance_fee_currency: string | null;
  editorial_rating: string | null;
  verified_at: Date;
  last_updated_at: Date;
  cover_photo: PhotoMedia | null;
}

interface ListingPhoto extends PhotoMedia {
  id: string;
  width: number;
  height: number;
  capturedAt: string;
  sortOrder: number;
}

interface ListingDetailRow {
  id: string;
  slug: string;
  type: string;
  neighborhood: string | null;
  street_address: string | null;
  latitude: number | null;
  longitude: number | null;
  location_precision: string;
  verified_at: Date;
  last_updated_at: Date;
  locale: string;
  name: string;
  description: string;
  city: string;
  region: string;
  accommodation: Record<string, unknown> | null;
  beach: Record<string, unknown> | null;
  editorial_rating: string | null;
  amenities: Array<{ code: string; name: string }>;
  photos: ListingPhoto[];
  contacts: Array<{ type: string; value: string }>;
}

export const listingsRouter = Router();

listingsRouter.get("/metadata", async (request, response) => {
  const { locale } = metadataQuerySchema.parse(request.query);
  const [regions, cities, amenities] = await Promise.all([
    pool.query<{ slug: string; name: string }>(
      `SELECT r.slug, rt.name
       FROM regions r
       JOIN region_translations rt ON rt.region_id = r.id
       WHERE rt.locale = $1
       ORDER BY rt.name`,
      [locale],
    ),
    pool.query<{ id: string; slug: string; name: string; regionSlug: string }>(
      `SELECT c.id, c.slug, ct.name, r.slug AS "regionSlug"
       FROM cities c
       JOIN city_translations ct ON ct.city_id = c.id
       JOIN regions r ON r.id = c.region_id
       WHERE ct.locale = $1
       ORDER BY ct.name`,
      [locale],
    ),
    pool.query<{ code: string; name: string }>(
      `SELECT a.amenity_code AS code, at.name
       FROM amenities a
       JOIN amenity_translations at ON at.amenity_id = a.id
       WHERE at.locale = $1
       ORDER BY at.name`,
      [locale],
    ),
  ]);
  response.json({
    regions: regions.rows,
    cities: cities.rows,
    amenities: amenities.rows,
  });
});

listingsRouter.get("/", async (request, response) => {
  const query = searchSchema.parse(request.query);
  const where: string[] = [
    "l.status = 'published'",
    `EXISTS (
      SELECT 1
      FROM owner_profiles op
      WHERE op.user_id = l.owner_id AND op.verification_status = 'verified'
    )`,
  ];
  const parameters: SearchParameter[] = [];

  const addParameter = (value: SearchParameter): string => {
    parameters.push(value);
    return `$${parameters.length}`;
  };

  if (query.region) {
    where.push(`r.slug = ${addParameter(query.region)}`);
  }
  if (query.city) {
    where.push(`c.slug = ${addParameter(query.city)}`);
  }
  if (query.type) {
    where.push(`l.type = ${addParameter(query.type)}`);
  }
  if (query.minPrice !== undefined) {
    where.push(`ad.price_amount >= ${addParameter(query.minPrice)}`);
  }
  if (query.maxPrice !== undefined) {
    where.push(`ad.price_amount <= ${addParameter(query.maxPrice)}`);
  }
  if (query.priceUnit) {
    where.push(`ad.price_unit = ${addParameter(query.priceUnit)}`);
  }
  if (query.minRating !== undefined) {
    where.push(`er.rating >= ${addParameter(query.minRating)}`);
  }
  if (query.amenities?.length) {
    const amenityCodes = addParameter(query.amenities);
    where.push(
      `(SELECT count(DISTINCT a.amenity_code)
        FROM listing_amenities la
        JOIN amenities a ON a.id = la.amenity_id
        WHERE la.listing_id = l.id AND a.amenity_code = ANY(${amenityCodes}::TEXT[]))
       = cardinality(${amenityCodes}::TEXT[])`,
    );
  }

  const whereClause = where.join(" AND ");
  const filterParameters = [...parameters];
  const countResult = await pool.query<{ total: string }>(
    `SELECT count(*)::TEXT AS total
     FROM listings l
     JOIN cities c ON c.id = l.city_id
     JOIN regions r ON r.id = c.region_id
     LEFT JOIN accommodation_details ad ON ad.listing_id = l.id
     LEFT JOIN editorial_ratings er ON er.listing_id = l.id
     WHERE ${whereClause}`,
    filterParameters,
  );
  const total = Number(countResult.rows[0]?.total ?? "0");

  const localeParameter = addParameter(query.locale);
  const limitParameter = addParameter(query.limit);
  const offsetParameter = addParameter((query.page - 1) * query.limit);
  const ordering = getOrdering(query.sort);

  const result = await pool.query<ListingCardRow>(
    `SELECT l.id, l.slug, l.type, lt.name, lt.description,
            l.neighborhood,
            -- Une fiche limitée à la ville ne doit jamais révéler ses coordonnées précises.
            CASE WHEN l.location_precision = 'exact' THEN l.latitude END AS latitude,
            CASE WHEN l.location_precision = 'exact' THEN l.longitude END AS longitude,
            l.location_precision,
            ct.name AS city, rt.name AS region,
            ad.price_amount, ad.currency, ad.price_unit,
            bd.entrance_fee_amount, bd.entrance_fee_currency,
            er.rating AS editorial_rating, l.verified_at, l.last_updated_at,
            (
              SELECT jsonb_build_object(
                'storageKey', p.storage_key,
                'mimeType', p.mime_type,
                'altText', pt.alt_text,
                'variants', COALESCE((
                  SELECT jsonb_agg(jsonb_build_object(
                    'kind', pv.variant,
                    'storageKey', pv.storage_key,
                    'mimeType', pv.mime_type,
                    'width', pv.width,
                    'height', pv.height
                  ) ORDER BY pv.width)
                  FROM photo_variants pv
                  WHERE pv.photo_id = p.id
                ), '[]'::JSONB)
              )
              FROM photos p
              JOIN photo_translations pt ON pt.photo_id = p.id AND pt.locale = ${localeParameter}
              WHERE p.listing_id = l.id AND NOT p.is_placeholder
              ORDER BY p.sort_order
              LIMIT 1
            ) AS cover_photo
     FROM listings l
     JOIN listing_translations lt ON lt.listing_id = l.id AND lt.locale = ${localeParameter}
     JOIN cities c ON c.id = l.city_id
     JOIN city_translations ct ON ct.city_id = c.id AND ct.locale = ${localeParameter}
     JOIN regions r ON r.id = c.region_id
     JOIN region_translations rt ON rt.region_id = r.id AND rt.locale = ${localeParameter}
     LEFT JOIN accommodation_details ad ON ad.listing_id = l.id
     LEFT JOIN beach_details bd ON bd.listing_id = l.id
     LEFT JOIN editorial_ratings er ON er.listing_id = l.id
     WHERE ${whereClause}
     ORDER BY ${ordering}
     LIMIT ${limitParameter} OFFSET ${offsetParameter}`,
    [...filterParameters, query.locale, query.limit, (query.page - 1) * query.limit],
  );

  response.json({
    items: result.rows.map(({ cover_photo, ...listing }) => ({
      ...listing,
      coverPhoto: cover_photo ? addMediaUrls(cover_photo) : null,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
    search: getSearchSummary(query),
  });
});

listingsRouter.get("/:slug", async (request, response) => {
  const slug = slugSchema.parse(request.params.slug);
  const { locale } = detailQuerySchema.parse(request.query);
  const result = await pool.query<ListingDetailRow>(
    `SELECT l.id, l.slug, l.type, l.neighborhood, l.street_address,
            -- La précision publique respecte le niveau choisi par le propriétaire.
            CASE WHEN l.location_precision = 'exact' THEN l.latitude END AS latitude,
            CASE WHEN l.location_precision = 'exact' THEN l.longitude END AS longitude,
            l.location_precision,
            l.verified_at, l.last_updated_at,
            lt.locale, lt.name, lt.description,
            ct.name AS city, rt.name AS region,
            CASE WHEN ad.id IS NOT NULL THEN jsonb_build_object(
              'priceAmount', ad.price_amount,
              'currency', ad.currency,
              'priceUnit', ad.price_unit,
              'roomCount', ad.room_count,
              'bedroomCount', ad.bedroom_count,
              'guestCapacity', ad.guest_capacity,
              'checkInConditions', adt.check_in_conditions,
              'checkOutConditions', adt.check_out_conditions,
              'cancellationConditions', adt.cancellation_conditions
            ) END AS accommodation,
            CASE WHEN bd.id IS NOT NULL THEN jsonb_build_object(
              'entranceFeeAmount', bd.entrance_fee_amount,
              'entranceFeeCurrency', bd.entrance_fee_currency,
              'accessDescription', bt.access_description,
              'onSiteServices', bt.on_site_services,
              'safetyInformation', bt.safety_information,
              'bestSeason', bt.best_season
            ) END AS beach,
            er.rating AS editorial_rating,
            COALESCE((
              SELECT jsonb_agg(jsonb_build_object(
                'code', a.amenity_code,
                'name', amenity_text.name
              ) ORDER BY a.amenity_code)
              FROM listing_amenities la
              JOIN amenities a ON a.id = la.amenity_id
              JOIN amenity_translations amenity_text
                ON amenity_text.amenity_id = a.id AND amenity_text.locale = $2
              WHERE la.listing_id = l.id
            ), '[]'::JSONB) AS amenities,
            COALESCE((
              SELECT jsonb_agg(jsonb_build_object(
                'id', p.id,
                'storageKey', p.storage_key,
                'mimeType', p.mime_type,
                'width', p.width,
                'height', p.height,
                'capturedAt', p.captured_at,
                'sortOrder', p.sort_order,
                'altText', pt.alt_text,
                'variants', COALESCE((
                  SELECT jsonb_agg(jsonb_build_object(
                    'kind', pv.variant,
                    'storageKey', pv.storage_key,
                    'mimeType', pv.mime_type,
                    'width', pv.width,
                    'height', pv.height
                  ) ORDER BY pv.width)
                  FROM photo_variants pv
                  WHERE pv.photo_id = p.id
                ), '[]'::JSONB)
              ) ORDER BY p.sort_order)
              FROM photos p
              JOIN photo_translations pt ON pt.photo_id = p.id AND pt.locale = $2
              WHERE p.listing_id = l.id AND NOT p.is_placeholder
            ), '[]'::JSONB) AS photos,
            COALESCE((
              SELECT jsonb_agg(jsonb_build_object(
                'type', lc.contact_type,
                'value', lc.value
              ) ORDER BY lc.contact_type)
              FROM listing_contacts lc
              WHERE lc.listing_id = l.id AND lc.is_public
            ), '[]'::JSONB) AS contacts
     FROM listings l
     JOIN listing_translations lt ON lt.listing_id = l.id AND lt.locale = $2
     JOIN cities c ON c.id = l.city_id
     JOIN city_translations ct ON ct.city_id = c.id AND ct.locale = $2
     JOIN regions r ON r.id = c.region_id
     JOIN region_translations rt ON rt.region_id = r.id AND rt.locale = $2
     LEFT JOIN accommodation_details ad ON ad.listing_id = l.id
     LEFT JOIN accommodation_detail_translations adt
       ON adt.accommodation_id = ad.id AND adt.locale = $2
     LEFT JOIN beach_details bd ON bd.listing_id = l.id
     LEFT JOIN beach_detail_translations bt ON bt.beach_id = bd.id AND bt.locale = $2
     LEFT JOIN editorial_ratings er ON er.listing_id = l.id
     WHERE l.slug = $1
       AND l.status = 'published'
       AND NOT l.is_demo
       AND EXISTS (
         SELECT 1
         FROM owner_profiles op
         WHERE op.user_id = l.owner_id AND op.verification_status = 'verified'
       )`,
    [slug, locale],
  );

  const listing = result.rows[0];
  if (!listing) {
    throw new HttpError(404, "LISTING_NOT_FOUND", "Fiche introuvable.");
  }

  const { photos, ...listingWithoutPhotos } = listing;
  response.json({
    listing: {
      ...listingWithoutPhotos,
      photos: photos.map(addMediaUrls),
    },
  });
});

function addMediaUrls<T extends PhotoMedia>(photo: T): T & {
  url: string;
  variants: Array<PhotoVariant & { url: string }>;
} {
  return {
    ...photo,
    url: getPublicMediaUrl(photo.storageKey),
    variants: photo.variants.map((variant) => ({
      ...variant,
      url: getPublicMediaUrl(variant.storageKey),
    })),
  };
}

function getOrdering(sort: SearchQuery["sort"]): string {
  switch (sort) {
    case "price_asc":
      return "ad.price_amount ASC NULLS LAST, er.rating DESC NULLS LAST, l.last_updated_at DESC";
    case "price_desc":
      return "ad.price_amount DESC NULLS LAST, er.rating DESC NULLS LAST, l.last_updated_at DESC";
    case "updated_desc":
      return "l.last_updated_at DESC";
    case "recommended":
      return "er.rating DESC NULLS LAST, l.last_updated_at DESC";
    default:
      throw new Error("Ordre de tri non pris en charge.");
  }
}

function getSearchSummary(query: SearchQuery): {
  locale: "fr" | "en";
  stayDurationDays: number | null;
  availabilityChecked: false;
} {
  const stayDurationDays = query.checkIn && query.checkOut
    ? Math.round((Date.parse(`${query.checkOut}T00:00:00Z`) - Date.parse(`${query.checkIn}T00:00:00Z`)) / 86_400_000)
    : null;

  return {
    locale: query.locale,
    stayDurationDays,
    availabilityChecked: false,
  };
}
