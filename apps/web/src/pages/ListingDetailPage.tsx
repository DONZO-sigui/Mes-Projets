import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { apiRequest, type ListingDetailData } from "../api";
import { BookingRequestForm } from "../components/BookingRequestForm";

function InfoSection({ title, children }: { title: string; children: ReactNode }) {
  return <section className="detail-section"><h2>{title}</h2>{children}</section>;
}

export default function ListingDetailPage() {
  const { slug = "" } = useParams();
  const { t, i18n } = useTranslation();
  const [listing, setListing] = useState<ListingDetailData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setListing(null);
    setError(null);
    void apiRequest<{ listing: ListingDetailData }>(
      `/listings/${encodeURIComponent(slug)}?locale=${i18n.language}`,
      { signal: controller.signal },
    )
      .then(({ listing: result }) => setListing(result))
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setError(cause instanceof Error ? cause.message : "");
      });
    return () => controller.abort();
  }, [slug, i18n.language]);

  if (error) {
    return (
      <main className="page-width state-card state-error" role="alert">
        <h1>{t("common.errorTitle")}</h1><p>{error}</p>
        <Link className="button button-secondary" to="/results">{t("listing.backToResults")}</Link>
      </main>
    );
  }
  if (!listing) {
    return <main className="page-width state-card"><p>{t("common.loading")}</p></main>;
  }

  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: "long" })
    .format(new Date(listing.last_updated_at));
  const typeLabel = t(`search.${listing.type}`);
  const price = listing.accommodation?.priceAmount;
  const priceUnit = listing.accommodation?.priceUnit;
  const mapUrl = listing.latitude !== null && listing.longitude !== null
    ? `https://www.openstreetmap.org/?mlat=${listing.latitude}&mlon=${listing.longitude}#map=14/${listing.latitude}/${listing.longitude}`
    : null;

  return (
    <main className="page-width detail-page">
      <Link className="back-link" to="/results"><span aria-hidden="true">←</span> {t("listing.backToResults")}</Link>
      <div className="detail-heading">
        <div>
          <p className="eyebrow">{typeLabel} · {listing.city}, {listing.region}</p>
          <h1>{listing.name}</h1>
          <p className="detail-subtitle">{[listing.neighborhood, listing.city, listing.region].filter(Boolean).join(", ")}</p>
        </div>
        <div className="detail-badges">
          {listing.verified_at && <span className="verified-pill">{t("listing.verified")}</span>}
          {listing.editorial_rating !== null && (
            <span className="rating"><span aria-hidden="true">★</span> {Number(listing.editorial_rating).toFixed(1)}</span>
          )}
        </div>
      </div>
      <div className={`detail-gallery${listing.photos.length === 0 ? " gallery-empty" : ""}`}>
        {listing.photos.length > 0 ? listing.photos.slice(0, 5).map((photo, index) => {
          const variant = photo.variants.find((item) => item.kind === (index === 0 ? "detail" : "card"))
            ?? photo.variants[0];
          return (
            <figure className={`gallery-image gallery-image-${index + 1}`} key={photo.id}>
              <img
                src={variant?.url ?? photo.url}
                alt={photo.altText}
                loading={index === 0 ? "eager" : "lazy"}
                width={variant?.width ?? photo.width}
                height={variant?.height ?? photo.height}
              />
            </figure>
          );
        }) : (
          <div className={`gallery-placeholder visual--${listing.type}`}>
            <span className="visual-sun" /><span className="visual-horizon" />
            <span>{t("listing.noPhotos")}</span>
          </div>
        )}
      </div>
      <div className="detail-layout">
        <div className="detail-main">
          <InfoSection title={t("listing.stayDetails")}>
            <p className="detail-description">{listing.description || t("listing.noDescription")}</p>
          </InfoSection>
          {listing.type === "beach" && listing.beach && (
            <InfoSection title={t("listing.beachAccess")}>
              <div className="detail-facts">
                <div><h3>{t("listing.beachAccess")}</h3><p>{listing.beach.accessDescription}</p></div>
                <div><h3>{t("listing.beachServices")}</h3><p>{listing.beach.onSiteServices}</p></div>
                <div><h3>{t("listing.beachSafety")}</h3><p>{listing.beach.safetyInformation}</p></div>
                <div><h3>{t("listing.bestSeason")}</h3><p>{listing.beach.bestSeason}</p></div>
              </div>
            </InfoSection>
          )}
          {listing.accommodation && (
            <InfoSection title={t("listing.description")}>
              <div className="detail-facts detail-facts-inline">
                {listing.accommodation.roomCount !== null && <span>{t("listing.rooms", { count: listing.accommodation.roomCount })}</span>}
                {listing.accommodation.bedroomCount !== null && <span>{t("listing.bedrooms", { count: listing.accommodation.bedroomCount })}</span>}
                {listing.accommodation.guestCapacity !== null && <span>{t("listing.capacity", { count: listing.accommodation.guestCapacity })}</span>}
              </div>
              <div className="detail-facts">
                <div><h3>{t("listing.checkIn")}</h3><p>{listing.accommodation.checkInConditions}</p></div>
                <div><h3>{t("listing.checkOut")}</h3><p>{listing.accommodation.checkOutConditions}</p></div>
                <div><h3>{t("listing.cancellation")}</h3><p>{listing.accommodation.cancellationConditions}</p></div>
              </div>
            </InfoSection>
          )}
          {listing.amenities.length > 0 && (
            <InfoSection title={t("listing.amenities")}>
              <ul className="amenity-list">
                {listing.amenities.map((amenity) => <li key={amenity.code}>{amenity.name}</li>)}
              </ul>
            </InfoSection>
          )}
          <InfoSection title={t("listing.location")}>
            <p className="detail-description">
              {[listing.street_address, listing.neighborhood, listing.city, listing.region].filter(Boolean).join(", ")}
            </p>
            {mapUrl && <a className="text-link" href={mapUrl} target="_blank" rel="noreferrer">{t("listing.openMap")} ↗</a>}
          </InfoSection>
          <p className="updated-note">{t("listing.updated", { date })}</p>
        </div>
        <aside className="detail-aside">
          <div className="contact-card">
            <p className="eyebrow">{t("listing.contacts")}</p>
            {listing.accommodation && price !== null && price !== undefined && (
              <p className="detail-price">
                {t("listing.from")} <strong>{new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 0 }).format(Number(price))} {listing.accommodation.currency}</strong>
                <span>{priceUnit === "night" ? t("listing.perNight") : t("listing.perMonth")}</span>
              </p>
            )}
            {listing.beach && (
              <p className="detail-price">
                {t("listing.entranceFee")} <strong>{listing.beach.entranceFeeAmount === null
                  ? t("listing.noFee")
                  : `${new Intl.NumberFormat(i18n.language).format(Number(listing.beach.entranceFeeAmount))} ${listing.beach.entranceFeeCurrency}`}</strong>
              </p>
            )}
            {listing.type !== "beach" && listing.contacts.some(
              (contact) => contact.type === "email" || contact.type === "whatsapp",
            ) && <BookingRequestForm listing={listing} />}
            <div className="contact-list">
              {listing.contacts.map((contact) => {
                const href = contact.type === "email"
                  ? `mailto:${contact.value}`
                  : contact.type === "whatsapp"
                    ? `https://wa.me/${contact.value.replace(/\D/g, "")}`
                    : `tel:${contact.value}`;
                return (
                  <a className="button button-secondary button-wide" href={href} key={contact.type}>
                    {t(`listing.${contact.type}`)} <span aria-hidden="true">↗</span>
                  </a>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
