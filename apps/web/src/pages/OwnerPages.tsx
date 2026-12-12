import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiRequest, type Locale, type ListingType } from "../api";
import { useAuth } from "../auth";
import { DashboardBackdrop } from "../components/DashboardBackdrop";
import { useMetadata } from "../hooks/useMetadata";

interface OwnerListingRow {
  id: string;
  slug: string;
  type: ListingType;
  status: string;
  last_updated_at: string;
  translations: Record<string, { name: string; description: string }>;
}

interface LocalizedText {
  name: string;
  description: string;
}

interface AccommodationText {
  checkInConditions: string;
  checkOutConditions: string;
  cancellationConditions: string;
}

interface BeachText {
  accessDescription: string;
  onSiteServices: string;
  safetyInformation: string;
  bestSeason: string;
}

interface ListingDraft {
  type: ListingType;
  slug: string;
  regionSlug: string;
  cityId: string;
  neighborhood: string;
  streetAddress: string;
  latitude: string;
  longitude: string;
  locationPrecision: "exact" | "city";
  translations: Record<Locale, LocalizedText>;
  priceAmount: string;
  currency: string;
  priceUnit: "" | "night" | "month";
  roomCount: string;
  bedroomCount: string;
  guestCapacity: string;
  accommodationTranslations: Record<Locale, AccommodationText>;
  entranceFeeAmount: string;
  entranceFeeCurrency: string;
  beachTranslations: Record<Locale, BeachText>;
  contactType: "phone" | "whatsapp" | "email";
  contactValue: string;
  amenityCodes: string[];
  contentRightsConfirmed: boolean;
  photoCount: number;
}

const emptyText = (): LocalizedText => ({ name: "", description: "" });
const emptyAccommodationText = (): AccommodationText => ({
  checkInConditions: "",
  checkOutConditions: "",
  cancellationConditions: "",
});
const emptyBeachText = (): BeachText => ({
  accessDescription: "",
  onSiteServices: "",
  safetyInformation: "",
  bestSeason: "",
});

function createEmptyDraft(): ListingDraft {
  return {
    type: "hotel",
    slug: "",
    regionSlug: "",
    cityId: "",
    neighborhood: "",
    streetAddress: "",
    latitude: "",
    longitude: "",
    locationPrecision: "city",
    translations: { fr: emptyText(), en: emptyText() },
    priceAmount: "",
    currency: "GNF",
    priceUnit: "night",
    roomCount: "",
    bedroomCount: "",
    guestCapacity: "",
    accommodationTranslations: { fr: emptyAccommodationText(), en: emptyAccommodationText() },
    entranceFeeAmount: "",
    entranceFeeCurrency: "GNF",
    beachTranslations: { fr: emptyBeachText(), en: emptyBeachText() },
    contactType: "phone",
    contactValue: "",
    amenityCodes: [],
    contentRightsConfirmed: false,
    photoCount: 0,
  };
}

export default function OwnerDashboardPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [items, setItems] = useState<OwnerListingRow[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<{ items: OwnerListingRow[] }>("/owner/listings", { signal: controller.signal })
      .then(({ items: rows }) => setItems(rows))
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setError(cause instanceof Error ? cause.message : "");
      });
    return () => controller.abort();
  }, []);

  return (
    <main className="page-width owner-page dashboard-page">
      <DashboardBackdrop />
      <div className="page-title-row">
        <div>
          <p className="eyebrow">{t("owner.eyebrow")}</p>
          <h1>{t("owner.title")}</h1>
          <p className="section-intro">{t("owner.intro")}</p>
        </div>
        <Link className="button button-primary" to="/owner/listings/new">{t("owner.newListing")} <span aria-hidden="true">＋</span></Link>
      </div>
      {user?.ownerVerificationStatus !== "verified" && (
        <div className="notice-card"><span className="notice-dot" /><p>{t("owner.pendingOwner")}</p></div>
      )}
      <section className="owner-list-section">
        <h2>{t("owner.yourListings")}</h2>
        {error ? (
          <p className="form-message" role="alert">{error}</p>
        ) : items.length === 0 ? (
          <div className="state-card state-empty">
            <span className="empty-sun" aria-hidden="true" />
            <h3>{t("owner.emptyTitle")}</h3>
            <p>{t("owner.emptyText")}</p>
            <Link className="button button-primary" to="/owner/listings/new">{t("owner.newListing")}</Link>
          </div>
        ) : (
          <div className="owner-list">
            {items.map((item) => {
              const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" })
                .format(new Date(item.last_updated_at));
              return (
                <article className="owner-list-item" key={item.id}>
                  <div className={`owner-type-mark visual--${item.type}`} aria-hidden="true"><span /></div>
                  <div className="owner-list-copy">
                    <span className="status-pill">{t(`owner.status.${item.status}`, { defaultValue: item.status })}</span>
                    <h3>{item.translations[i18n.language]?.name || item.slug}</h3>
                    <p>{t(`search.${item.type}`)} · {t("listing.updated", { date })}</p>
                  </div>
                  <Link className="button button-secondary" to={`/owner/listings/${item.id}`}>{t("owner.edit")}</Link>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

interface OwnerListingDetails extends Omit<OwnerListingRow, "translations"> {
  cityId: string;
  neighborhood: string | null;
  streetAddress: string | null;
  latitude: number | null;
  longitude: number | null;
  locationPrecision: "exact" | "city";
  photoCount: number;
  translations: Record<Locale, LocalizedText | undefined>;
  contacts: Array<{ type: ListingDraft["contactType"]; value: string }>;
  amenityCodes: string[];
  accommodation: {
    priceAmount: string | null;
    currency: string;
    priceUnit: "night" | "month" | null;
    roomCount: number | null;
    bedroomCount: number | null;
    guestCapacity: number | null;
    translations: Record<Locale, AccommodationText | undefined>;
  } | null;
  beach: {
    entranceFeeAmount: string | null;
    entranceFeeCurrency: string;
    translations: Record<Locale, BeachText | undefined>;
  } | null;
}

export function ListingEditorPage() {
  const { listingId } = useParams();
  const isNew = listingId === undefined;
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { metadata, error: metadataError } = useMetadata();
  const [draft, setDraft] = useState(createEmptyDraft);
  const [locale, setLocale] = useState<Locale>(i18n.language === "en" ? "en" : "fr");
  const [isLoading, setIsLoading] = useState(!isNew);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedMessage, setSavedMessage] = useState("");

  useEffect(() => {
    if (!listingId) {
      setIsLoading(false);
      return;
    }
    const controller = new AbortController();
    void apiRequest<{ listing: OwnerListingDetails }>(`/owner/listings/${listingId}`, {
      signal: controller.signal,
    })
      .then(({ listing }) => {
        const city = metadata?.cities.find((item) => item.id === listing.cityId);
        setDraft((current) => ({
          ...current,
          type: listing.type,
          slug: listing.slug,
          regionSlug: city?.regionSlug ?? "",
          cityId: listing.cityId,
          neighborhood: listing.neighborhood ?? "",
          streetAddress: listing.streetAddress ?? "",
          latitude: listing.latitude === null ? "" : String(listing.latitude),
          longitude: listing.longitude === null ? "" : String(listing.longitude),
          locationPrecision: listing.locationPrecision,
          translations: {
            fr: listing.translations.fr ?? emptyText(),
            en: listing.translations.en ?? emptyText(),
          },
          priceAmount: listing.accommodation?.priceAmount ?? "",
          currency: listing.accommodation?.currency ?? "GNF",
          priceUnit: listing.accommodation?.priceUnit ?? "",
          roomCount: listing.accommodation?.roomCount === null || listing.accommodation?.roomCount === undefined
            ? ""
            : String(listing.accommodation.roomCount),
          bedroomCount: listing.accommodation?.bedroomCount === null || listing.accommodation?.bedroomCount === undefined
            ? ""
            : String(listing.accommodation.bedroomCount),
          guestCapacity: listing.accommodation?.guestCapacity === null || listing.accommodation?.guestCapacity === undefined
            ? ""
            : String(listing.accommodation.guestCapacity),
          accommodationTranslations: {
            fr: listing.accommodation?.translations.fr ?? emptyAccommodationText(),
            en: listing.accommodation?.translations.en ?? emptyAccommodationText(),
          },
          entranceFeeAmount: listing.beach?.entranceFeeAmount ?? "",
          entranceFeeCurrency: listing.beach?.entranceFeeCurrency ?? "GNF",
          beachTranslations: {
            fr: listing.beach?.translations.fr ?? emptyBeachText(),
            en: listing.beach?.translations.en ?? emptyBeachText(),
          },
          contactType: listing.contacts[0]?.type ?? "phone",
          contactValue: listing.contacts[0]?.value ?? "",
          amenityCodes: listing.amenityCodes,
          photoCount: listing.photoCount,
          contentRightsConfirmed: false,
        }));
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setError(cause instanceof Error ? cause.message : "");
      })
      .finally(() => setIsLoading(false));
    return () => controller.abort();
  }, [listingId, metadata?.cities]);

  const availableCities = useMemo(
    () => metadata?.cities.filter((city) => !draft.regionSlug || city.regionSlug === draft.regionSlug) ?? [],
    [draft.regionSlug, metadata],
  );

  function update<K extends keyof ListingDraft>(key: K, value: ListingDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function updateLocalized<K extends keyof LocalizedText>(key: K, value: LocalizedText[K]) {
    setDraft((current) => ({
      ...current,
      translations: { ...current.translations, [locale]: { ...current.translations[locale], [key]: value } },
    }));
  }

  function updateAccommodation<K extends keyof AccommodationText>(key: K, value: AccommodationText[K]) {
    setDraft((current) => ({
      ...current,
      accommodationTranslations: {
        ...current.accommodationTranslations,
        [locale]: { ...current.accommodationTranslations[locale], [key]: value },
      },
    }));
  }

  function updateBeach<K extends keyof BeachText>(key: K, value: BeachText[K]) {
    setDraft((current) => ({
      ...current,
      beachTranslations: { ...current.beachTranslations, [locale]: { ...current.beachTranslations[locale], [key]: value } },
    }));
  }

  function buildPayload() {
    if (!draft.cityId) {
      throw new Error(t("owner.cityRequired"));
    }
    if (Boolean(draft.latitude) !== Boolean(draft.longitude)) {
      throw new Error(t("owner.coordinatesTogether"));
    }
    if (draft.type !== "beach" && Boolean(draft.priceAmount) !== Boolean(draft.priceUnit)) {
      throw new Error(t("search.budgetUnitRequired"));
    }
    const common = {
      cityId: draft.cityId,
      type: draft.type,
      slug: draft.slug,
      neighborhood: draft.neighborhood || null,
      streetAddress: draft.streetAddress || null,
      ...(draft.latitude && draft.longitude
        ? { latitude: Number(draft.latitude), longitude: Number(draft.longitude) }
        : {}),
      locationPrecision: draft.locationPrecision,
      translations: draft.translations,
      contacts: draft.contactValue ? [{ type: draft.contactType, value: draft.contactValue }] : [],
      amenityCodes: draft.amenityCodes,
      contentRightsConfirmed: draft.contentRightsConfirmed,
    };
    if (draft.type === "beach") {
      return {
        ...common,
        type: "beach" as const,
        beach: {
          entranceFeeAmount: draft.entranceFeeAmount ? Number(draft.entranceFeeAmount) : null,
          entranceFeeCurrency: draft.entranceFeeCurrency,
          translations: draft.beachTranslations,
        },
      };
    }
    return {
      ...common,
      type: draft.type,
      accommodation: {
        ...(draft.priceAmount ? { priceAmount: Number(draft.priceAmount), priceUnit: draft.priceUnit } : {}),
        currency: draft.currency,
        ...(draft.roomCount ? { roomCount: Number(draft.roomCount) } : {}),
        ...(draft.bedroomCount ? { bedroomCount: Number(draft.bedroomCount) } : {}),
        ...(draft.guestCapacity ? { guestCapacity: Number(draft.guestCapacity) } : {}),
        translations: draft.accommodationTranslations,
      },
    };
  }

  async function saveListing(): Promise<string> {
    const input = buildPayload();
    const result = await apiRequest<{ listing: { id: string; status: string } }>(
      isNew ? "/owner/listings" : `/owner/listings/${listingId}`,
      { method: isNew ? "POST" : "PUT", body: JSON.stringify(input) },
    );
    setSavedMessage(t("owner.saved"));
    if (isNew) {
      navigate(`/owner/listings/${result.listing.id}`, { replace: true });
    }
    return result.listing.id;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSavedMessage("");
    setIsSaving(true);
    try {
      await saveListing();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "");
    } finally {
      setIsSaving(false);
    }
  }

  async function submitForReview() {
    setError("");
    setSavedMessage("");
    setIsSaving(true);
    try {
      const savedId = await saveListing();
      await apiRequest(`/owner/listings/${savedId}/submit`, { method: "POST" });
      setSavedMessage(t("owner.submitted"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "");
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return <main className="page-width state-card"><p>{t("common.loading")}</p></main>;
  }

  return (
    <main className="page-width editor-page">
      <Link className="back-link" to="/owner"><span aria-hidden="true">←</span> {t("owner.back")}</Link>
      <div className="page-title-row">
        <div>
          <p className="eyebrow">{t("owner.eyebrow")}</p>
          <h1>{t(isNew ? "owner.createTitle" : "owner.editTitle")}</h1>
        </div>
      </div>
      {(error || metadataError) && <p className="form-message" role="alert">{error || metadataError}</p>}
      {savedMessage && <p className="success-message" role="status">{savedMessage}</p>}
      <form className="editor-form" onSubmit={submit}>
        <section className="editor-section">
          <div className="editor-section-heading">
            <div><p className="eyebrow">01</p><h2>{t("owner.editorTitle")}</h2></div>
            <label className="field-label type-field">
              <span>{t("search.type")}</span>
              <select value={draft.type} onChange={(event) => update("type", event.target.value as ListingType)}>
                <option value="hotel">{t("search.hotel")}</option>
                <option value="apartment">{t("search.apartment")}</option>
                <option value="beach">{t("search.beach")}</option>
              </select>
            </label>
          </div>
          <div className="editor-grid editor-grid-two">
            <label className="field-label">
              <span>{t("owner.slug")}</span>
              <input required minLength={1} maxLength={120} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={draft.slug} onChange={(event) => update("slug", event.target.value)} />
            </label>
            <label className="field-label">
              <span>{t("owner.region")}</span>
              <select value={draft.regionSlug} onChange={(event) => {
                update("regionSlug", event.target.value);
                update("cityId", "");
              }}>
                <option value="">{t("search.allRegions")}</option>
                {metadata?.regions.map((region) => <option value={region.slug} key={region.slug}>{region.name}</option>)}
              </select>
            </label>
            <label className="field-label">
              <span>{t("owner.city")}</span>
              <select required value={draft.cityId} onChange={(event) => update("cityId", event.target.value)}>
                <option value="">{t("search.allCities")}</option>
                {availableCities.map((city) => <option value={city.id} key={city.id}>{city.name}</option>)}
              </select>
            </label>
            <label className="field-label">
              <span>{t("owner.neighborhood")}</span>
              <input maxLength={160} value={draft.neighborhood} onChange={(event) => update("neighborhood", event.target.value)} />
            </label>
            <label className="field-label">
              <span>{t("owner.streetAddress")}</span>
              <input maxLength={300} value={draft.streetAddress} onChange={(event) => update("streetAddress", event.target.value)} />
            </label>
            <label className="field-label">
              <span>{t("owner.locationPrecision")}</span>
              <select value={draft.locationPrecision} onChange={(event) => update("locationPrecision", event.target.value as "exact" | "city")}>
                <option value="city">{t("owner.cityLocation")}</option>
                <option value="exact">{t("owner.exactLocation")}</option>
              </select>
            </label>
            <label className="field-label">
              <span>{t("owner.latitude")}</span>
              <input type="number" step="any" min="-90" max="90" value={draft.latitude} onChange={(event) => update("latitude", event.target.value)} />
            </label>
            <label className="field-label">
              <span>{t("owner.longitude")}</span>
              <input type="number" step="any" min="-180" max="180" value={draft.longitude} onChange={(event) => update("longitude", event.target.value)} />
            </label>
          </div>
        </section>

        <section className="editor-section">
          <div className="editor-section-heading">
            <div><p className="eyebrow">02</p><h2>{t("owner.content")}</h2></div>
            <div className="locale-tabs" role="group" aria-label={t("owner.content")}>
              {(["fr", "en"] as const).map((code) => (
                <button className={locale === code ? "is-active" : ""} type="button" key={code} onClick={() => setLocale(code)}>
                  {t(`common.${code}`)}
                </button>
              ))}
            </div>
          </div>
          <p className="field-hint">{t("owner.formHint")}</p>
          <div className="editor-grid">
            <label className="field-label">
              <span>{t("owner.name")} · {t(`common.${locale}`)}</span>
              <input maxLength={200} value={draft.translations[locale].name} onChange={(event) => updateLocalized("name", event.target.value)} />
            </label>
            <label className="field-label">
              <span>{t("owner.description")} · {t(`common.${locale}`)}</span>
              <textarea rows={5} maxLength={10000} value={draft.translations[locale].description} onChange={(event) => updateLocalized("description", event.target.value)} />
            </label>
          </div>
        </section>

        {draft.type === "beach" ? (
          <section className="editor-section">
            <div className="editor-section-heading"><div><p className="eyebrow">03</p><h2>{t("search.beach")}</h2></div></div>
            <div className="editor-grid editor-grid-two">
              <label className="field-label">
                <span>{t("owner.entranceFeeAmount")}</span>
                <input type="number" min="0" step="any" value={draft.entranceFeeAmount} onChange={(event) => update("entranceFeeAmount", event.target.value)} />
              </label>
              <label className="field-label">
                <span>{t("owner.currency")}</span>
                <input required pattern="[A-Z]{3}" maxLength={3} value={draft.entranceFeeCurrency} onChange={(event) => update("entranceFeeCurrency", event.target.value.toUpperCase())} />
              </label>
              <label className="field-label">
                <span>{t("owner.accessDescription")} · {t(`common.${locale}`)}</span>
                <textarea rows={3} maxLength={5000} value={draft.beachTranslations[locale].accessDescription} onChange={(event) => updateBeach("accessDescription", event.target.value)} />
              </label>
              <label className="field-label">
                <span>{t("owner.onSiteServices")} · {t(`common.${locale}`)}</span>
                <textarea rows={3} maxLength={5000} value={draft.beachTranslations[locale].onSiteServices} onChange={(event) => updateBeach("onSiteServices", event.target.value)} />
              </label>
              <label className="field-label">
                <span>{t("owner.safetyInformation")} · {t(`common.${locale}`)}</span>
                <textarea rows={3} maxLength={5000} value={draft.beachTranslations[locale].safetyInformation} onChange={(event) => updateBeach("safetyInformation", event.target.value)} />
              </label>
              <label className="field-label">
                <span>{t("owner.bestSeason")} · {t(`common.${locale}`)}</span>
                <textarea rows={2} maxLength={1000} value={draft.beachTranslations[locale].bestSeason} onChange={(event) => updateBeach("bestSeason", event.target.value)} />
              </label>
            </div>
          </section>
        ) : (
          <section className="editor-section">
            <div className="editor-section-heading"><div><p className="eyebrow">03</p><h2>{t("owner.stayDetails")}</h2></div></div>
            <div className="editor-grid editor-grid-three">
              <label className="field-label">
                <span>{t("owner.priceAmount")}</span>
                <input type="number" min="0" step="any" value={draft.priceAmount} onChange={(event) => update("priceAmount", event.target.value)} />
              </label>
              <label className="field-label">
                <span>{t("owner.currency")}</span>
                <input required pattern="[A-Z]{3}" maxLength={3} value={draft.currency} onChange={(event) => update("currency", event.target.value.toUpperCase())} />
              </label>
              <label className="field-label">
                <span>{t("search.priceUnit")}</span>
                <select value={draft.priceUnit} onChange={(event) => update("priceUnit", event.target.value as ListingDraft["priceUnit"])}>
                  <option value="">{t("search.selectUnit")}</option>
                  <option value="night">{t("search.perNight")}</option>
                  <option value="month">{t("search.perMonth")}</option>
                </select>
              </label>
              <label className="field-label">
                <span>{t("owner.roomCount")}</span>
                <input type="number" min="0" max="500" step="1" value={draft.roomCount} onChange={(event) => update("roomCount", event.target.value)} />
              </label>
              <label className="field-label">
                <span>{t("owner.bedroomCount")}</span>
                <input type="number" min="0" max="500" step="1" value={draft.bedroomCount} onChange={(event) => update("bedroomCount", event.target.value)} />
              </label>
              <label className="field-label">
                <span>{t("owner.guestCapacity")}</span>
                <input type="number" min="1" max="1000" step="1" value={draft.guestCapacity} onChange={(event) => update("guestCapacity", event.target.value)} />
              </label>
            </div>
            <div className="editor-grid editor-grid-three editor-subsection">
              <label className="field-label">
                <span>{t("owner.checkInConditions")} · {t(`common.${locale}`)}</span>
                <textarea rows={3} maxLength={2000} value={draft.accommodationTranslations[locale].checkInConditions} onChange={(event) => updateAccommodation("checkInConditions", event.target.value)} />
              </label>
              <label className="field-label">
                <span>{t("owner.checkOutConditions")} · {t(`common.${locale}`)}</span>
                <textarea rows={3} maxLength={2000} value={draft.accommodationTranslations[locale].checkOutConditions} onChange={(event) => updateAccommodation("checkOutConditions", event.target.value)} />
              </label>
              <label className="field-label">
                <span>{t("owner.cancellationConditions")} · {t(`common.${locale}`)}</span>
                <textarea rows={3} maxLength={5000} value={draft.accommodationTranslations[locale].cancellationConditions} onChange={(event) => updateAccommodation("cancellationConditions", event.target.value)} />
              </label>
            </div>
          </section>
        )}

        <section className="editor-section">
          <div className="editor-section-heading"><div><p className="eyebrow">04</p><h2>{t("search.amenities")}</h2></div></div>
          <div className="checkbox-grid">
            {metadata?.amenities.map((amenity) => (
              <label className="checkbox-label" key={amenity.code}>
                <input
                  type="checkbox"
                  checked={draft.amenityCodes.includes(amenity.code)}
                  onChange={(event) => update("amenityCodes", event.target.checked
                    ? [...draft.amenityCodes, amenity.code]
                    : draft.amenityCodes.filter((code) => code !== amenity.code))}
                />
                <span>{amenity.name}</span>
              </label>
            ))}
          </div>
        </section>

        <section className="editor-section">
          <div className="editor-section-heading"><div><p className="eyebrow">05</p><h2>{t("listing.contacts")}</h2></div></div>
          <div className="editor-grid editor-grid-two">
            <label className="field-label">
              <span>{t("owner.contactType")}</span>
              <select value={draft.contactType} onChange={(event) => update("contactType", event.target.value as ListingDraft["contactType"])}>
                <option value="phone">{t("listing.phone")}</option>
                <option value="whatsapp">{t("listing.whatsapp")}</option>
                <option value="email">{t("listing.email")}</option>
              </select>
            </label>
            <label className="field-label">
              <span>{t(`listing.${draft.contactType}`)}</span>
              <input
                type={draft.contactType === "email" ? "email" : "tel"}
                maxLength={254}
                value={draft.contactValue}
                onChange={(event) => update("contactValue", event.target.value)}
              />
            </label>
          </div>
        </section>

        {!isNew && (
          <PhotoUploader listingId={listingId!} photoCount={draft.photoCount} onUploaded={(count) => update("photoCount", count)} />
        )}

        <section className="editor-actions">
          <label className="checkbox-label rights-check">
            <input
              type="checkbox"
              checked={draft.contentRightsConfirmed}
              onChange={(event) => update("contentRightsConfirmed", event.target.checked)}
            />
            <span>{t("owner.rights")}</span>
          </label>
          <div className="editor-buttons">
            <button className="button button-secondary" type="submit" disabled={isSaving}>
              {t(isSaving ? "owner.saving" : "owner.save")}
            </button>
            <button className="button button-primary" type="button" disabled={isSaving} onClick={() => void submitForReview()}>
              {t("owner.submitReview")}
            </button>
          </div>
        </section>
      </form>
    </main>
  );
}

function PhotoUploader({
  listingId,
  photoCount,
  onUploaded,
}: {
  listingId: string;
  photoCount: number;
  onUploaded: (count: number) => void;
}) {
  const { t } = useTranslation();
  const [file, setFile] = useState<File | null>(null);
  const [capturedAt, setCapturedAt] = useState("");
  const [altFr, setAltFr] = useState("");
  const [altEn, setAltEn] = useState("");
  const [error, setError] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const previewUrl = useMemo(() => file ? URL.createObjectURL(file) : "", [file]);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    setError("");
    if (selected && (selected.size > 5 * 1024 * 1024 || !["image/jpeg", "image/webp"].includes(selected.type))) {
      setError(t("owner.invalidPhoto"));
      setFile(null);
      event.target.value = "";
      return;
    }
    setFile(selected);
  }

  async function upload() {
    if (!file || !capturedAt || !altFr.trim() || !altEn.trim()) {
      setError(t("owner.photoFieldsRequired"));
      return;
    }
    setError("");
    setIsUploading(true);
    try {
      // Le fichier source passe par S3 ; l'API le valide et génère ensuite les variantes WebP.
      const { upload: intent } = await apiRequest<{
        upload: { url: string; fields: Record<string, string>; storageKey: string };
      }>(`/owner/listings/${listingId}/photos/upload-intent`, {
        method: "POST",
        body: JSON.stringify({ mimeType: file.type }),
      });
      const formData = new FormData();
      for (const [key, value] of Object.entries(intent.fields)) {
        formData.append(key, value);
      }
      formData.append("file", file);
      const uploadResponse = await fetch(intent.url, { method: "POST", body: formData });
      if (!uploadResponse.ok) {
        throw new Error(t("owner.photoUploadFailed"));
      }
      await apiRequest(`/owner/listings/${listingId}/photos`, {
        method: "POST",
        body: JSON.stringify({
          storageKey: intent.storageKey,
          capturedAt,
          altText: { fr: altFr, en: altEn },
        }),
      });
      onUploaded(photoCount + 1);
      setFile(null);
      setCapturedAt("");
      setAltFr("");
      setAltEn("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("owner.photoUploadFailed"));
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <section className="editor-section photo-uploader">
      <div className="editor-section-heading">
        <div><p className="eyebrow">06</p><h2>{t("owner.photosTitle")}</h2></div>
        <span className="photo-count">{t("owner.photoCount", { count: photoCount })}</span>
      </div>
      <p className="field-hint">{t("owner.photosIntro")}</p>
      <div className="photo-upload-layout">
        <label className="photo-dropzone">
          {previewUrl ? <img src={previewUrl} alt="" /> : <span className="photo-plus" aria-hidden="true">＋</span>}
          <span>{t("owner.choosePhoto")}</span>
          <input type="file" accept="image/jpeg,image/webp" onChange={chooseFile} />
        </label>
        <div className="editor-grid editor-grid-two">
          <label className="field-label">
            <span>{t("owner.capturedAt")}</span>
            <input type="date" value={capturedAt} onChange={(event) => setCapturedAt(event.target.value)} />
          </label>
          <label className="field-label">
            <span>{t("owner.altText")} · {t("common.french")}</span>
            <input maxLength={500} value={altFr} onChange={(event) => setAltFr(event.target.value)} />
          </label>
          <label className="field-label">
            <span>{t("owner.altText")} · {t("common.english")}</span>
            <input maxLength={500} value={altEn} onChange={(event) => setAltEn(event.target.value)} />
          </label>
          <button className="button button-secondary" type="button" disabled={isUploading || !file} onClick={() => void upload()}>
            {t(isUploading ? "owner.uploading" : "owner.uploadPhoto")}
          </button>
        </div>
      </div>
      {(error || !listingId) && <p className="form-message" role="alert">{error || t("owner.needsSave")}</p>}
    </section>
  );
}
