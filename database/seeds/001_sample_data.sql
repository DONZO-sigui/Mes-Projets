INSERT INTO locales (locale_code, name)
VALUES ('fr', 'Français'), ('en', 'English')
ON CONFLICT (locale_code) DO NOTHING;

INSERT INTO roles (role_key)
VALUES ('traveler'), ('owner'), ('admin')
ON CONFLICT (role_key) DO NOTHING;

-- Les comptes et fiches ci-dessous sont fictifs, invités et non publiables.
INSERT INTO users (id, email, status, preferred_locale)
VALUES
    ('10000000-0000-4000-8000-000000000001', 'demo-owner-conakry@example.invalid', 'invited', 'fr'),
    ('10000000-0000-4000-8000-000000000002', 'demo-owner-kindia@example.invalid', 'invited', 'fr'),
    ('10000000-0000-4000-8000-000000000003', 'demo-owner-labe@example.invalid', 'invited', 'fr'),
    ('10000000-0000-4000-8000-000000000004', 'demo-owner-kankan@example.invalid', 'invited', 'fr'),
    ('10000000-0000-4000-8000-000000000005', 'demo-admin@example.invalid', 'invited', 'fr')
ON CONFLICT (id) DO NOTHING;

INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id
FROM users u
JOIN roles r ON r.role_key = 'owner'
WHERE u.id IN (
    '10000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000004'
)
ON CONFLICT DO NOTHING;

INSERT INTO user_roles (user_id, role_id)
SELECT u.id, r.id
FROM users u
JOIN roles r ON r.role_key = 'admin'
WHERE u.id = '10000000-0000-4000-8000-000000000005'
ON CONFLICT DO NOTHING;

INSERT INTO owner_profiles (user_id, display_name)
VALUES
    ('10000000-0000-4000-8000-000000000001', 'Propriétaire démo Conakry'),
    ('10000000-0000-4000-8000-000000000002', 'Propriétaire démo Kindia'),
    ('10000000-0000-4000-8000-000000000003', 'Propriétaire démo Labé'),
    ('10000000-0000-4000-8000-000000000004', 'Propriétaire démo Kankan')
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO regions (id, region_code, slug)
VALUES
    ('20000000-0000-4000-8000-000000000001', 'BOKE', 'boke'),
    ('20000000-0000-4000-8000-000000000002', 'CONAKRY', 'conakry'),
    ('20000000-0000-4000-8000-000000000003', 'FARANAH', 'faranah'),
    ('20000000-0000-4000-8000-000000000004', 'KANKAN', 'kankan'),
    ('20000000-0000-4000-8000-000000000005', 'KINDIA', 'kindia'),
    ('20000000-0000-4000-8000-000000000006', 'LABE', 'labe'),
    ('20000000-0000-4000-8000-000000000007', 'MAMOU', 'mamou'),
    ('20000000-0000-4000-8000-000000000008', 'NZEREKORE', 'nzerekore')
ON CONFLICT (id) DO NOTHING;

INSERT INTO region_translations (region_id, locale, name)
VALUES
    ('20000000-0000-4000-8000-000000000001', 'fr', 'Boké'),
    ('20000000-0000-4000-8000-000000000001', 'en', 'Boke'),
    ('20000000-0000-4000-8000-000000000002', 'fr', 'Conakry'),
    ('20000000-0000-4000-8000-000000000002', 'en', 'Conakry'),
    ('20000000-0000-4000-8000-000000000003', 'fr', 'Faranah'),
    ('20000000-0000-4000-8000-000000000003', 'en', 'Faranah'),
    ('20000000-0000-4000-8000-000000000004', 'fr', 'Kankan'),
    ('20000000-0000-4000-8000-000000000004', 'en', 'Kankan'),
    ('20000000-0000-4000-8000-000000000005', 'fr', 'Kindia'),
    ('20000000-0000-4000-8000-000000000005', 'en', 'Kindia'),
    ('20000000-0000-4000-8000-000000000006', 'fr', 'Labé'),
    ('20000000-0000-4000-8000-000000000006', 'en', 'Labe'),
    ('20000000-0000-4000-8000-000000000007', 'fr', 'Mamou'),
    ('20000000-0000-4000-8000-000000000007', 'en', 'Mamou'),
    ('20000000-0000-4000-8000-000000000008', 'fr', 'Nzérékoré'),
    ('20000000-0000-4000-8000-000000000008', 'en', 'Nzerekore')
ON CONFLICT (region_id, locale) DO NOTHING;

INSERT INTO cities (id, region_id, slug)
VALUES
    ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'boke'),
    ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 'conakry'),
    ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003', 'faranah'),
    ('30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000004', 'kankan'),
    ('30000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000005', 'kindia'),
    ('30000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000006', 'labe'),
    ('30000000-0000-4000-8000-000000000007', '20000000-0000-4000-8000-000000000007', 'mamou'),
    ('30000000-0000-4000-8000-000000000008', '20000000-0000-4000-8000-000000000008', 'nzerekore')
ON CONFLICT (id) DO NOTHING;

INSERT INTO city_translations (city_id, locale, name)
VALUES
    ('30000000-0000-4000-8000-000000000001', 'fr', 'Boké'),
    ('30000000-0000-4000-8000-000000000001', 'en', 'Boke'),
    ('30000000-0000-4000-8000-000000000002', 'fr', 'Conakry'),
    ('30000000-0000-4000-8000-000000000002', 'en', 'Conakry'),
    ('30000000-0000-4000-8000-000000000003', 'fr', 'Faranah'),
    ('30000000-0000-4000-8000-000000000003', 'en', 'Faranah'),
    ('30000000-0000-4000-8000-000000000004', 'fr', 'Kankan'),
    ('30000000-0000-4000-8000-000000000004', 'en', 'Kankan'),
    ('30000000-0000-4000-8000-000000000005', 'fr', 'Kindia'),
    ('30000000-0000-4000-8000-000000000005', 'en', 'Kindia'),
    ('30000000-0000-4000-8000-000000000006', 'fr', 'Labé'),
    ('30000000-0000-4000-8000-000000000006', 'en', 'Labe'),
    ('30000000-0000-4000-8000-000000000007', 'fr', 'Mamou'),
    ('30000000-0000-4000-8000-000000000007', 'en', 'Mamou'),
    ('30000000-0000-4000-8000-000000000008', 'fr', 'Nzérékoré'),
    ('30000000-0000-4000-8000-000000000008', 'en', 'Nzerekore')
ON CONFLICT (city_id, locale) DO NOTHING;

INSERT INTO listings (
    id, owner_id, city_id, type, slug, status, neighborhood,
    location_precision, is_demo
)
VALUES
    ('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 'hotel', 'demo-hotel-conakry', 'draft', 'Quartier de démonstration', 'city', true),
    ('40000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000005', 'apartment', 'demo-apartment-kindia', 'draft', 'Quartier de démonstration', 'city', true),
    ('40000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000006', 'hotel', 'demo-hotel-labe', 'draft', 'Quartier de démonstration', 'city', true),
    ('40000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000004', 'apartment', 'demo-apartment-kankan', 'draft', 'Quartier de démonstration', 'city', true),
    ('40000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 'beach', 'demo-beach-conakry', 'draft', 'Site de démonstration', 'city', true),
    ('40000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 'beach', 'demo-beach-boke', 'draft', 'Site de démonstration', 'city', true),
    ('40000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000003', 'beach', 'demo-beach-faranah', 'draft', 'Site de démonstration', 'city', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO listing_translations (listing_id, locale, name, description)
VALUES
    ('40000000-0000-4000-8000-000000000001', 'fr', '[DÉMO] Hôtel à Conakry', 'Fiche fictive de démonstration. Remplacer par des informations vérifiées avant toute publication.'),
    ('40000000-0000-4000-8000-000000000001', 'en', '[DEMO] Hotel in Conakry', 'Fictional demo listing. Replace with verified information before publication.'),
    ('40000000-0000-4000-8000-000000000002', 'fr', '[DÉMO] Appartement à Kindia', 'Fiche fictive de démonstration. Remplacer par des informations vérifiées avant toute publication.'),
    ('40000000-0000-4000-8000-000000000002', 'en', '[DEMO] Apartment in Kindia', 'Fictional demo listing. Replace with verified information before publication.'),
    ('40000000-0000-4000-8000-000000000003', 'fr', '[DÉMO] Hôtel à Labé', 'Fiche fictive de démonstration. Remplacer par des informations vérifiées avant toute publication.'),
    ('40000000-0000-4000-8000-000000000003', 'en', '[DEMO] Hotel in Labe', 'Fictional demo listing. Replace with verified information before publication.'),
    ('40000000-0000-4000-8000-000000000004', 'fr', '[DÉMO] Appartement à Kankan', 'Fiche fictive de démonstration. Remplacer par des informations vérifiées avant toute publication.'),
    ('40000000-0000-4000-8000-000000000004', 'en', '[DEMO] Apartment in Kankan', 'Fictional demo listing. Replace with verified information before publication.'),
    ('40000000-0000-4000-8000-000000000005', 'fr', '[DÉMO] Plage à Conakry', 'Fiche de plage fictive. Les accès, services et informations de sécurité doivent être vérifiés avant publication.'),
    ('40000000-0000-4000-8000-000000000005', 'en', '[DEMO] Beach in Conakry', 'Fictional beach listing. Access, services and safety information must be verified before publication.'),
    ('40000000-0000-4000-8000-000000000006', 'fr', '[DÉMO] Plage à Boké', 'Fiche de plage fictive. Les accès, services et informations de sécurité doivent être vérifiés avant publication.'),
    ('40000000-0000-4000-8000-000000000006', 'en', '[DEMO] Beach in Boke', 'Fictional beach listing. Access, services and safety information must be verified before publication.'),
    ('40000000-0000-4000-8000-000000000007', 'fr', '[DÉMO] Plage à Faranah', 'Fiche de plage fictive. Les accès, services et informations de sécurité doivent être vérifiés avant publication.'),
    ('40000000-0000-4000-8000-000000000007', 'en', '[DEMO] Beach in Faranah', 'Fictional beach listing. Access, services and safety information must be verified before publication.')
ON CONFLICT (listing_id, locale) DO NOTHING;

INSERT INTO accommodation_details (
    listing_id, price_amount, currency, price_unit, room_count, bedroom_count, guest_capacity
)
VALUES
    ('40000000-0000-4000-8000-000000000001', 650000, 'GNF', 'night', 18, 18, 36),
    ('40000000-0000-4000-8000-000000000002', 450000, 'GNF', 'night', 1, 2, 4),
    ('40000000-0000-4000-8000-000000000003', 520000, 'GNF', 'night', 12, 12, 24),
    ('40000000-0000-4000-8000-000000000004', 3000000, 'GNF', 'month', 1, 2, 4)
ON CONFLICT (listing_id) DO NOTHING;

INSERT INTO accommodation_detail_translations (
    accommodation_id, locale, check_in_conditions, check_out_conditions, cancellation_conditions
)
SELECT a.id, locales.locale,
       CASE locales.locale WHEN 'fr' THEN 'Exemple : horaire à confirmer.' ELSE 'Example: time to be confirmed.' END,
       CASE locales.locale WHEN 'fr' THEN 'Exemple : horaire à confirmer.' ELSE 'Example: time to be confirmed.' END,
       CASE locales.locale WHEN 'fr' THEN 'Conditions de démonstration, à confirmer.' ELSE 'Demo conditions, to be confirmed.' END
FROM accommodation_details a
JOIN (VALUES
    ('40000000-0000-4000-8000-000000000001'::UUID),
    ('40000000-0000-4000-8000-000000000002'::UUID),
    ('40000000-0000-4000-8000-000000000003'::UUID),
    ('40000000-0000-4000-8000-000000000004'::UUID)
) AS demo(listing_id) ON demo.listing_id = a.listing_id
CROSS JOIN (VALUES ('fr'), ('en')) AS locales(locale)
ON CONFLICT (accommodation_id, locale) DO NOTHING;

INSERT INTO beach_details (listing_id, entrance_fee_amount, entrance_fee_currency)
VALUES
    ('40000000-0000-4000-8000-000000000005', NULL, 'GNF'),
    ('40000000-0000-4000-8000-000000000006', NULL, 'GNF'),
    ('40000000-0000-4000-8000-000000000007', NULL, 'GNF')
ON CONFLICT (listing_id) DO NOTHING;

INSERT INTO beach_detail_translations (
    beach_id, locale, access_description, on_site_services, safety_information, best_season
)
SELECT b.id, locales.locale,
       CASE locales.locale WHEN 'fr' THEN 'Accès fictif à vérifier sur place.' ELSE 'Fictional access details; verify on site.' END,
       CASE locales.locale WHEN 'fr' THEN 'Services de démonstration, non confirmés.' ELSE 'Demo services, not confirmed.' END,
       CASE locales.locale WHEN 'fr' THEN 'Informations de sécurité non vérifiées : ne pas utiliser pour une visite.' ELSE 'Safety information is unverified; do not rely on it for a visit.' END,
       CASE locales.locale WHEN 'fr' THEN 'À renseigner après vérification locale.' ELSE 'To be added after local verification.' END
FROM beach_details b
JOIN listings l ON l.id = b.listing_id
    AND l.slug IN ('demo-beach-conakry', 'demo-beach-boke', 'demo-beach-faranah')
CROSS JOIN (VALUES ('fr'), ('en')) AS locales(locale)
ON CONFLICT (beach_id, locale) DO NOTHING;

INSERT INTO amenities (id, amenity_code)
VALUES
    ('50000000-0000-4000-8000-000000000001', 'air_conditioning'),
    ('50000000-0000-4000-8000-000000000002', 'hot_water'),
    ('50000000-0000-4000-8000-000000000003', 'wifi'),
    ('50000000-0000-4000-8000-000000000004', 'kitchen')
ON CONFLICT (id) DO NOTHING;

INSERT INTO amenity_translations (amenity_id, locale, name)
VALUES
    ('50000000-0000-4000-8000-000000000001', 'fr', 'Climatisation'),
    ('50000000-0000-4000-8000-000000000001', 'en', 'Air conditioning'),
    ('50000000-0000-4000-8000-000000000002', 'fr', 'Eau chaude'),
    ('50000000-0000-4000-8000-000000000002', 'en', 'Hot water'),
    ('50000000-0000-4000-8000-000000000003', 'fr', 'Wi-Fi'),
    ('50000000-0000-4000-8000-000000000003', 'en', 'Wi-Fi'),
    ('50000000-0000-4000-8000-000000000004', 'fr', 'Cuisine'),
    ('50000000-0000-4000-8000-000000000004', 'en', 'Kitchen')
ON CONFLICT (amenity_id, locale) DO NOTHING;

INSERT INTO listing_amenities (listing_id, amenity_id)
VALUES
    ('40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001'),
    ('40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002'),
    ('40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000003'),
    ('40000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000004'),
    ('40000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000003'),
    ('40000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000001'),
    ('40000000-0000-4000-8000-000000000004', '50000000-0000-4000-8000-000000000004')
ON CONFLICT DO NOTHING;

INSERT INTO editorial_ratings (listing_id, rating, rated_by, rationale)
VALUES
    ('40000000-0000-4000-8000-000000000001', 4.0, '10000000-0000-4000-8000-000000000005', 'Note fictive réservée à la démonstration.'),
    ('40000000-0000-4000-8000-000000000002', 3.5, '10000000-0000-4000-8000-000000000005', 'Note fictive réservée à la démonstration.'),
    ('40000000-0000-4000-8000-000000000003', 4.5, '10000000-0000-4000-8000-000000000005', 'Note fictive réservée à la démonstration.'),
    ('40000000-0000-4000-8000-000000000004', 3.0, '10000000-0000-4000-8000-000000000005', 'Note fictive réservée à la démonstration.'),
    ('40000000-0000-4000-8000-000000000005', 4.0, '10000000-0000-4000-8000-000000000005', 'Note fictive réservée à la démonstration.'),
    ('40000000-0000-4000-8000-000000000006', 3.5, '10000000-0000-4000-8000-000000000005', 'Note fictive réservée à la démonstration.'),
    ('40000000-0000-4000-8000-000000000007', 3.0, '10000000-0000-4000-8000-000000000005', 'Note fictive réservée à la démonstration.')
ON CONFLICT (listing_id) DO NOTHING;

-- Images factices : aucun fichier ni contenu photo réel n'est inclus dans le seed.
INSERT INTO photos (
    id, listing_id, storage_key, mime_type, byte_size, sort_order, is_placeholder
)
SELECT
    md5(l.slug || '-photo-' || image_no)::UUID,
    l.id,
    'demo/' || l.slug || '/photo-' || lpad(image_no::TEXT, 2, '0') || '.webp',
    'image/webp',
    NULL,
    image_no,
    true
FROM listings l
CROSS JOIN generate_series(1, 5) AS series(image_no)
WHERE l.is_demo
  AND l.slug IN (
      'demo-hotel-conakry',
      'demo-apartment-kindia',
      'demo-hotel-labe',
      'demo-apartment-kankan',
      'demo-beach-conakry',
      'demo-beach-boke',
      'demo-beach-faranah'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO photo_translations (photo_id, locale, alt_text)
SELECT p.id, lt.locale,
       CASE lt.locale
           WHEN 'fr' THEN 'Image de démonstration ' || p.sort_order || ' pour ' || lt.name
           ELSE 'Demo image ' || p.sort_order || ' for ' || lt.name
       END
FROM photos p
JOIN listing_translations lt ON lt.listing_id = p.listing_id
JOIN listings l ON l.id = p.listing_id
WHERE p.is_placeholder
  AND l.slug IN (
      'demo-hotel-conakry',
      'demo-apartment-kindia',
      'demo-hotel-labe',
      'demo-apartment-kankan',
      'demo-beach-conakry',
      'demo-beach-boke',
      'demo-beach-faranah'
  )
ON CONFLICT (photo_id, locale) DO NOTHING;
