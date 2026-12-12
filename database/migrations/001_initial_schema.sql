CREATE TYPE account_status AS ENUM ('invited', 'active', 'suspended', 'deleted');
CREATE TYPE owner_verification_status AS ENUM ('pending_review', 'verified', 'rejected', 'suspended');
CREATE TYPE listing_type AS ENUM ('hotel', 'apartment', 'beach');
CREATE TYPE listing_status AS ENUM ('draft', 'pending_review', 'published', 'rejected', 'archived');
CREATE TYPE accommodation_price_unit AS ENUM ('night', 'month');
CREATE TYPE listing_contact_type AS ENUM ('phone', 'whatsapp', 'email');
CREATE TYPE moderation_action AS ENUM ('submitted', 'approved', 'rejected', 'returned', 'suspended');

CREATE TABLE locales (
    locale_code TEXT PRIMARY KEY CHECK (length(locale_code) BETWEEN 2 AND 10),
    name TEXT NOT NULL
);

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT,
    phone TEXT,
    password_hash TEXT,
    status account_status NOT NULL DEFAULT 'invited',
    preferred_locale TEXT NOT NULL DEFAULT 'fr' REFERENCES locales(locale_code),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    CHECK (email IS NOT NULL OR phone IS NOT NULL OR status = 'deleted'),
    CHECK (status <> 'active' OR password_hash IS NOT NULL)
);

CREATE UNIQUE INDEX users_email_lower_unique
    ON users (lower(email))
    WHERE email IS NOT NULL;
CREATE UNIQUE INDEX users_phone_unique
    ON users (phone)
    WHERE phone IS NOT NULL;

CREATE TABLE roles (
    id SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    role_key TEXT NOT NULL UNIQUE CHECK (role_key IN ('traveler', 'owner', 'admin'))
);

CREATE TABLE user_roles (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id SMALLINT NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE owner_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE RESTRICT,
    display_name TEXT NOT NULL,
    verification_status owner_verification_status NOT NULL DEFAULT 'pending_review',
    reviewed_by UUID REFERENCES users(id) ON DELETE RESTRICT,
    reviewed_at TIMESTAMPTZ,
    internal_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (
        (verification_status = 'pending_review' AND reviewed_at IS NULL AND reviewed_by IS NULL)
        OR
        (verification_status <> 'pending_review' AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL)
    )
);

CREATE TABLE regions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    region_code TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE
);

CREATE TABLE region_translations (
    region_id UUID NOT NULL REFERENCES regions(id) ON DELETE CASCADE,
    locale TEXT NOT NULL REFERENCES locales(locale_code) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    PRIMARY KEY (region_id, locale)
);

CREATE TABLE cities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    region_id UUID NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
    slug TEXT NOT NULL,
    UNIQUE (region_id, slug)
);

CREATE TABLE city_translations (
    city_id UUID NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
    locale TEXT NOT NULL REFERENCES locales(locale_code) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    PRIMARY KEY (city_id, locale)
);

CREATE TABLE listings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES owner_profiles(user_id) ON DELETE RESTRICT,
    city_id UUID NOT NULL REFERENCES cities(id) ON DELETE RESTRICT,
    type listing_type NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    status listing_status NOT NULL DEFAULT 'draft',
    neighborhood TEXT,
    street_address TEXT,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    location_precision TEXT NOT NULL DEFAULT 'exact'
        CHECK (location_precision IN ('exact', 'city')),
    verified_at TIMESTAMPTZ,
    verified_by UUID REFERENCES users(id) ON DELETE RESTRICT,
    content_rights_confirmed_at TIMESTAMPTZ,
    is_demo BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((latitude IS NULL) = (longitude IS NULL)),
    CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
    CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
    CHECK (
        (status = 'published' AND verified_at IS NOT NULL AND verified_by IS NOT NULL)
        OR status <> 'published'
    )
);

CREATE INDEX listings_search_idx ON listings (status, type, city_id);
CREATE INDEX listings_owner_idx ON listings (owner_id);

CREATE TABLE listing_translations (
    listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    locale TEXT NOT NULL REFERENCES locales(locale_code) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    PRIMARY KEY (listing_id, locale)
);

CREATE TABLE accommodation_details (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    listing_id UUID NOT NULL UNIQUE REFERENCES listings(id) ON DELETE CASCADE,
    price_amount NUMERIC(12, 2) CHECK (price_amount IS NULL OR price_amount >= 0),
    currency CHAR(3) NOT NULL DEFAULT 'GNF',
    price_unit accommodation_price_unit,
    room_count SMALLINT CHECK (room_count IS NULL OR room_count >= 0),
    bedroom_count SMALLINT CHECK (bedroom_count IS NULL OR bedroom_count >= 0),
    guest_capacity SMALLINT CHECK (guest_capacity IS NULL OR guest_capacity > 0),
    CHECK ((price_amount IS NULL) = (price_unit IS NULL)),
    CHECK (currency = upper(currency))
);

CREATE INDEX accommodation_price_idx
    ON accommodation_details (price_unit, price_amount);

CREATE TABLE accommodation_detail_translations (
    accommodation_id UUID NOT NULL REFERENCES accommodation_details(id) ON DELETE CASCADE,
    locale TEXT NOT NULL REFERENCES locales(locale_code) ON DELETE RESTRICT,
    check_in_conditions TEXT NOT NULL,
    check_out_conditions TEXT NOT NULL,
    cancellation_conditions TEXT NOT NULL,
    PRIMARY KEY (accommodation_id, locale)
);

CREATE TABLE beach_details (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    listing_id UUID NOT NULL UNIQUE REFERENCES listings(id) ON DELETE CASCADE,
    entrance_fee_amount NUMERIC(12, 2) CHECK (entrance_fee_amount IS NULL OR entrance_fee_amount >= 0),
    entrance_fee_currency CHAR(3) NOT NULL DEFAULT 'GNF',
    CHECK (entrance_fee_currency = upper(entrance_fee_currency))
);

CREATE TABLE beach_detail_translations (
    beach_id UUID NOT NULL REFERENCES beach_details(id) ON DELETE CASCADE,
    locale TEXT NOT NULL REFERENCES locales(locale_code) ON DELETE RESTRICT,
    access_description TEXT NOT NULL,
    on_site_services TEXT NOT NULL,
    safety_information TEXT NOT NULL,
    best_season TEXT NOT NULL,
    PRIMARY KEY (beach_id, locale)
);

CREATE TABLE amenities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    amenity_code TEXT NOT NULL UNIQUE
);

CREATE TABLE amenity_translations (
    amenity_id UUID NOT NULL REFERENCES amenities(id) ON DELETE CASCADE,
    locale TEXT NOT NULL REFERENCES locales(locale_code) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    PRIMARY KEY (amenity_id, locale)
);

CREATE TABLE listing_amenities (
    listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    amenity_id UUID NOT NULL REFERENCES amenities(id) ON DELETE RESTRICT,
    PRIMARY KEY (listing_id, amenity_id)
);

CREATE TABLE listing_contacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    contact_type listing_contact_type NOT NULL,
    value TEXT NOT NULL,
    is_public BOOLEAN NOT NULL DEFAULT true,
    UNIQUE (listing_id, contact_type)
);

CREATE TABLE photos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    storage_key TEXT NOT NULL UNIQUE,
    mime_type TEXT NOT NULL CHECK (mime_type IN ('image/avif', 'image/jpeg', 'image/png', 'image/webp')),
    byte_size BIGINT,
    width INTEGER,
    height INTEGER,
    captured_at DATE,
    sort_order SMALLINT NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
    is_placeholder BOOLEAN NOT NULL DEFAULT false,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (
        is_placeholder
        OR (
            byte_size IS NOT NULL AND byte_size > 0
            AND width IS NOT NULL AND height IS NOT NULL
            AND captured_at IS NOT NULL
        )
    ),
    CHECK (width IS NULL OR width > 0),
    CHECK (height IS NULL OR height > 0)
);

CREATE INDEX photos_listing_order_idx ON photos (listing_id, sort_order);

CREATE TABLE photo_translations (
    photo_id UUID NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
    locale TEXT NOT NULL REFERENCES locales(locale_code) ON DELETE RESTRICT,
    alt_text TEXT NOT NULL,
    PRIMARY KEY (photo_id, locale)
);

CREATE TYPE photo_variant_kind AS ENUM ('thumbnail', 'card', 'detail');

CREATE TABLE photo_variants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    photo_id UUID NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
    variant photo_variant_kind NOT NULL,
    storage_key TEXT NOT NULL UNIQUE,
    mime_type TEXT NOT NULL CHECK (mime_type IN ('image/avif', 'image/jpeg', 'image/png', 'image/webp')),
    byte_size BIGINT NOT NULL CHECK (byte_size > 0),
    width INTEGER NOT NULL CHECK (width > 0),
    height INTEGER NOT NULL CHECK (height > 0),
    generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (photo_id, variant)
);

CREATE TABLE editorial_ratings (
    listing_id UUID PRIMARY KEY REFERENCES listings(id) ON DELETE CASCADE,
    rating NUMERIC(2, 1) NOT NULL CHECK (rating BETWEEN 0 AND 5),
    rated_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    rated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    rationale TEXT
);

CREATE INDEX editorial_ratings_rating_idx ON editorial_ratings (rating DESC);

CREATE TABLE listing_moderation_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    admin_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    action moderation_action NOT NULL,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX listing_moderation_listing_date_idx
    ON listing_moderation_events (listing_id, created_at DESC);

CREATE TABLE owner_moderation_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id UUID NOT NULL REFERENCES owner_profiles(user_id) ON DELETE CASCADE,
    admin_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    action moderation_action NOT NULL,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE user_consent_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    consent_type TEXT NOT NULL,
    notice_version TEXT NOT NULL,
    granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    withdrawn_at TIMESTAMPTZ,
    CHECK (withdrawn_at IS NULL OR withdrawn_at >= granted_at)
);

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := clock_timestamp();
    RETURN NEW;
END;
$$;

CREATE TRIGGER users_set_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER owner_profiles_set_updated_at
    BEFORE UPDATE ON owner_profiles
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE FUNCTION set_listing_last_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD.status = 'published'
        AND NEW.status = 'published'
        AND (
            NEW.owner_id IS DISTINCT FROM OLD.owner_id
            OR NEW.city_id IS DISTINCT FROM OLD.city_id
            OR NEW.type IS DISTINCT FROM OLD.type
            OR NEW.slug IS DISTINCT FROM OLD.slug
            OR NEW.neighborhood IS DISTINCT FROM OLD.neighborhood
            OR NEW.street_address IS DISTINCT FROM OLD.street_address
            OR NEW.latitude IS DISTINCT FROM OLD.latitude
            OR NEW.longitude IS DISTINCT FROM OLD.longitude
            OR NEW.location_precision IS DISTINCT FROM OLD.location_precision
            OR NEW.content_rights_confirmed_at IS DISTINCT FROM OLD.content_rights_confirmed_at
            OR NEW.is_demo IS DISTINCT FROM OLD.is_demo
        ) THEN
        NEW.status := 'pending_review';
        NEW.verified_at := NULL;
        NEW.verified_by := NULL;
    END IF;

    NEW.last_updated_at := clock_timestamp();
    RETURN NEW;
END;
$$;

CREATE TRIGGER listings_set_last_updated_at
    BEFORE UPDATE ON listings
    FOR EACH ROW EXECUTE FUNCTION set_listing_last_updated_at();

-- Les modifications des contenus liés rafraîchissent aussi la date visible sur la fiche.
CREATE OR REPLACE FUNCTION touch_listing_from_child()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    affected_listing_id UUID;
    affected_parent_id UUID;
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF TG_TABLE_NAME = 'listing_translations'
            OR TG_TABLE_NAME = 'accommodation_details'
            OR TG_TABLE_NAME = 'beach_details'
            OR TG_TABLE_NAME = 'listing_amenities'
            OR TG_TABLE_NAME = 'listing_contacts'
            OR TG_TABLE_NAME = 'photos'
            OR TG_TABLE_NAME = 'editorial_ratings' THEN
            affected_listing_id := OLD.listing_id;
        ELSIF TG_TABLE_NAME = 'accommodation_detail_translations' THEN
            affected_parent_id := OLD.accommodation_id;
            SELECT listing_id INTO affected_listing_id
            FROM accommodation_details WHERE id = affected_parent_id;
        ELSIF TG_TABLE_NAME = 'beach_detail_translations' THEN
            affected_parent_id := OLD.beach_id;
            SELECT listing_id INTO affected_listing_id
            FROM beach_details WHERE id = affected_parent_id;
        ELSIF TG_TABLE_NAME = 'photo_translations' THEN
            affected_parent_id := OLD.photo_id;
            SELECT listing_id INTO affected_listing_id
            FROM photos WHERE id = affected_parent_id;
        END IF;
    ELSE
        IF TG_TABLE_NAME = 'listing_translations'
            OR TG_TABLE_NAME = 'accommodation_details'
            OR TG_TABLE_NAME = 'beach_details'
            OR TG_TABLE_NAME = 'listing_amenities'
            OR TG_TABLE_NAME = 'listing_contacts'
            OR TG_TABLE_NAME = 'photos'
            OR TG_TABLE_NAME = 'editorial_ratings' THEN
            affected_listing_id := NEW.listing_id;
        ELSIF TG_TABLE_NAME = 'accommodation_detail_translations' THEN
            affected_parent_id := NEW.accommodation_id;
            SELECT listing_id INTO affected_listing_id
            FROM accommodation_details WHERE id = affected_parent_id;
        ELSIF TG_TABLE_NAME = 'beach_detail_translations' THEN
            affected_parent_id := NEW.beach_id;
            SELECT listing_id INTO affected_listing_id
            FROM beach_details WHERE id = affected_parent_id;
        ELSIF TG_TABLE_NAME = 'photo_translations' THEN
            affected_parent_id := NEW.photo_id;
            SELECT listing_id INTO affected_listing_id
            FROM photos WHERE id = affected_parent_id;
        END IF;
    END IF;

    UPDATE listings
    SET status = CASE WHEN status = 'published' THEN 'pending_review' ELSE status END,
        verified_at = CASE WHEN status = 'published' THEN NULL ELSE verified_at END,
        verified_by = CASE WHEN status = 'published' THEN NULL ELSE verified_by END,
        last_updated_at = clock_timestamp()
    WHERE id = affected_listing_id;

    RETURN NULL;
END;
$$;

CREATE TRIGGER listing_translations_touch_listing
    AFTER INSERT OR UPDATE OR DELETE ON listing_translations
    FOR EACH ROW EXECUTE FUNCTION touch_listing_from_child();
CREATE TRIGGER accommodation_details_touch_listing
    AFTER INSERT OR UPDATE OR DELETE ON accommodation_details
    FOR EACH ROW EXECUTE FUNCTION touch_listing_from_child();
CREATE TRIGGER accommodation_translations_touch_listing
    AFTER INSERT OR UPDATE OR DELETE ON accommodation_detail_translations
    FOR EACH ROW EXECUTE FUNCTION touch_listing_from_child();
CREATE TRIGGER beach_details_touch_listing
    AFTER INSERT OR UPDATE OR DELETE ON beach_details
    FOR EACH ROW EXECUTE FUNCTION touch_listing_from_child();
CREATE TRIGGER beach_translations_touch_listing
    AFTER INSERT OR UPDATE OR DELETE ON beach_detail_translations
    FOR EACH ROW EXECUTE FUNCTION touch_listing_from_child();
CREATE TRIGGER listing_amenities_touch_listing
    AFTER INSERT OR UPDATE OR DELETE ON listing_amenities
    FOR EACH ROW EXECUTE FUNCTION touch_listing_from_child();
CREATE TRIGGER listing_contacts_touch_listing
    AFTER INSERT OR UPDATE OR DELETE ON listing_contacts
    FOR EACH ROW EXECUTE FUNCTION touch_listing_from_child();
CREATE TRIGGER photos_touch_listing
    AFTER INSERT OR UPDATE OR DELETE ON photos
    FOR EACH ROW EXECUTE FUNCTION touch_listing_from_child();
CREATE TRIGGER photo_translations_touch_listing
    AFTER INSERT OR UPDATE OR DELETE ON photo_translations
    FOR EACH ROW EXECUTE FUNCTION touch_listing_from_child();
CREATE TRIGGER editorial_ratings_touch_listing
    AFTER INSERT OR UPDATE OR DELETE ON editorial_ratings
    FOR EACH ROW EXECUTE FUNCTION touch_listing_from_child();

-- La publication est bloquée tant que la fiche n'a pas passé les contrôles requis.
CREATE OR REPLACE FUNCTION validate_listing_publication()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    owner_status owner_verification_status;
    valid_photo_count INTEGER;
    translated_amenity_count INTEGER;
BEGIN
    IF NEW.status <> 'published' THEN
        RETURN NEW;
    END IF;

    IF NEW.is_demo THEN
        RAISE EXCEPTION 'Une fiche de démonstration ne peut pas être publiée.';
    END IF;

    SELECT verification_status INTO owner_status
    FROM owner_profiles
    WHERE user_id = NEW.owner_id;

    IF owner_status IS DISTINCT FROM 'verified' THEN
        RAISE EXCEPTION 'Le propriétaire doit être validé avant la publication.';
    END IF;

    IF NEW.verified_at IS NULL OR NEW.verified_by IS NULL OR NOT EXISTS (
        SELECT 1
        FROM user_roles ur
        JOIN roles r ON r.id = ur.role_id
        WHERE ur.user_id = NEW.verified_by AND r.role_key = 'admin'
    ) THEN
        RAISE EXCEPTION 'La validation de la fiche par un administrateur est requise.';
    END IF;

    IF NEW.street_address IS NULL OR btrim(NEW.street_address) = ''
        OR NEW.neighborhood IS NULL OR btrim(NEW.neighborhood) = ''
        OR NEW.latitude IS NULL OR NEW.longitude IS NULL
        OR NEW.content_rights_confirmed_at IS NULL THEN
        RAISE EXCEPTION 'Adresse, quartier, position et droits de contenu sont requis.';
    END IF;

    IF (
        SELECT count(*)
        FROM city_translations
        WHERE city_id = NEW.city_id
          AND locale IN ('fr', 'en')
          AND name <> '' AND btrim(name) <> ''
    ) <> 2 OR (
        SELECT count(*)
        FROM cities c
        JOIN region_translations rt ON rt.region_id = c.region_id
        WHERE c.id = NEW.city_id
          AND rt.locale IN ('fr', 'en')
          AND rt.name <> '' AND btrim(rt.name) <> ''
    ) <> 2 THEN
        RAISE EXCEPTION 'La ville et la région doivent être disponibles en français et en anglais.';
    END IF;

    IF (
        SELECT count(*)
        FROM listing_translations
        WHERE listing_id = NEW.id
          AND name <> '' AND btrim(name) <> ''
          AND description <> '' AND btrim(description) <> ''
          AND locale IN ('fr', 'en')
    ) <> 2 THEN
        RAISE EXCEPTION 'La fiche doit avoir un nom et une description en français et en anglais.';
    END IF;

    SELECT count(*) INTO valid_photo_count
    FROM photos p
    WHERE p.listing_id = NEW.id
      AND NOT p.is_placeholder
      AND p.captured_at IS NOT NULL
      AND (
          SELECT count(*)
          FROM photo_translations pt
          WHERE pt.photo_id = p.id
            AND pt.alt_text <> '' AND btrim(pt.alt_text) <> ''
            AND pt.locale IN ('fr', 'en')
      ) = 2;

    IF valid_photo_count < 5 THEN
        RAISE EXCEPTION 'La fiche doit avoir au moins cinq photos réelles datées avec textes alternatifs bilingues.';
    END IF;

    IF NEW.type IN ('hotel', 'apartment') THEN
        IF NOT EXISTS (
            SELECT 1
            FROM accommodation_details a
            WHERE a.listing_id = NEW.id
              AND a.price_amount IS NOT NULL
              AND a.price_unit IS NOT NULL
              AND a.room_count IS NOT NULL
              AND a.guest_capacity IS NOT NULL
        ) THEN
            RAISE EXCEPTION 'Le tarif et la capacité de l''hébergement sont requis.';
        END IF;

        IF (
            SELECT count(*)
            FROM accommodation_details a
            JOIN accommodation_detail_translations t ON t.accommodation_id = a.id
            WHERE a.listing_id = NEW.id
              AND t.check_in_conditions <> '' AND btrim(t.check_in_conditions) <> ''
              AND t.check_out_conditions <> '' AND btrim(t.check_out_conditions) <> ''
              AND t.cancellation_conditions <> '' AND btrim(t.cancellation_conditions) <> ''
              AND t.locale IN ('fr', 'en')
        ) <> 2 THEN
            RAISE EXCEPTION 'Les conditions de séjour doivent être renseignées dans les deux langues.';
        END IF;

        IF NOT EXISTS (SELECT 1 FROM listing_contacts WHERE listing_id = NEW.id) THEN
            RAISE EXCEPTION 'Un moyen de contact est requis pour un hébergement.';
        END IF;

        SELECT count(*)
        INTO translated_amenity_count
        FROM listing_amenities la
        WHERE la.listing_id = NEW.id
          AND (
              SELECT count(*)
              FROM amenity_translations at
              WHERE at.amenity_id = la.amenity_id
                AND at.locale IN ('fr', 'en')
                AND at.name <> '' AND btrim(at.name) <> ''
          ) = 2;

        IF translated_amenity_count = 0 THEN
            RAISE EXCEPTION 'Au moins un équipement traduit est requis pour un hébergement.';
        END IF;
    ELSE
        IF (
            SELECT count(*)
            FROM beach_details b
            JOIN beach_detail_translations t ON t.beach_id = b.id
            WHERE b.listing_id = NEW.id
              AND t.access_description <> '' AND btrim(t.access_description) <> ''
              AND t.on_site_services <> '' AND btrim(t.on_site_services) <> ''
              AND t.safety_information <> '' AND btrim(t.safety_information) <> ''
              AND t.best_season <> '' AND btrim(t.best_season) <> ''
              AND t.locale IN ('fr', 'en')
        ) <> 2 THEN
            RAISE EXCEPTION 'Une plage doit avoir ses informations d''accès, services, sécurité et saison dans les deux langues.';
        END IF;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM editorial_ratings er
        JOIN user_roles ur ON ur.user_id = er.rated_by
        JOIN roles r ON r.id = ur.role_id AND r.role_key = 'admin'
        WHERE er.listing_id = NEW.id
    ) THEN
        RAISE EXCEPTION 'Une note éditoriale attribuée par un administrateur est requise.';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER listings_validate_publication
    BEFORE INSERT OR UPDATE ON listings
    FOR EACH ROW EXECUTE FUNCTION validate_listing_publication();

-- Une suspension du propriétaire retire ses fiches publiées de l'annuaire.
CREATE OR REPLACE FUNCTION unpublish_listings_for_unverified_owner()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.verification_status <> 'verified' THEN
        UPDATE listings
        SET status = 'pending_review', verified_at = NULL, verified_by = NULL
        WHERE owner_id = NEW.user_id AND status = 'published';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER owner_profiles_unpublish_on_status_change
    AFTER UPDATE OF verification_status ON owner_profiles
    FOR EACH ROW
    WHEN (OLD.verification_status IS DISTINCT FROM NEW.verification_status)
    EXECUTE FUNCTION unpublish_listings_for_unverified_owner();

COMMENT ON TABLE editorial_ratings IS
    'Notes éditoriales de phase 1 ; distinctes des avis voyageurs prévus en phase 2.';
COMMENT ON TABLE photos IS
    'Métadonnées des photos ; les fichiers sont stockés hors de PostgreSQL.';
COMMENT ON TABLE photo_variants IS
    'Tailles optimisées pour servir des images responsives et chargées à la demande.';
COMMENT ON COLUMN listings.is_demo IS
    'Les fiches de démonstration ne doivent jamais être publiées ni indexées.';
