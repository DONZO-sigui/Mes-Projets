import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { ListingCardData } from "../api";

export function ListingCard({ listing }: { listing: ListingCardData }) {
  const { t, i18n } = useTranslation();
  const typeLabel = t(`search.${listing.type}`);
  const cover = listing.coverPhoto?.variants.find((variant) => variant.kind === "card")
    ?? listing.coverPhoto?.variants[0];
  const price = listing.price_amount
    ? new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 0 }).format(Number(listing.price_amount))
    : null;
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" })
    .format(new Date(listing.last_updated_at));

  return (
    <article className="listing-card">
      <Link className={`listing-card-image visual--${listing.type}`} to={`/places/${listing.slug}`}>
        {cover && listing.coverPhoto ? (
          <img
            src={cover.url}
            alt={listing.coverPhoto.altText}
            loading="lazy"
            width={cover.width}
            height={cover.height}
          />
        ) : (
          <span className="visual-fallback" role="img" aria-label={typeLabel}>
            <span className="visual-sun" />
            <span className="visual-horizon" />
          </span>
        )}
        {listing.verified_at && <span className="verified-pill">{t("listing.verified")}</span>}
        <span className="type-pill">{typeLabel}</span>
      </Link>
      <div className="listing-card-body">
        <div className="listing-card-heading">
          <div>
            <p className="listing-location">{listing.city}, {listing.region}</p>
            <h3><Link to={`/places/${listing.slug}`}>{listing.name}</Link></h3>
          </div>
          {listing.editorial_rating !== null && (
            <span className="rating"><span aria-hidden="true">★</span> {Number(listing.editorial_rating).toFixed(1)}</span>
          )}
        </div>
        <p className="listing-summary">{listing.description}</p>
        <div className="listing-card-bottom">
          <div className="price-line">
            {price ? (
              <>
                <span className="price-value">{price} {listing.currency}</span>
                <span className="price-unit">
                  {listing.price_unit === "night" ? t("listing.perNight") : t("listing.perMonth")}
                </span>
              </>
            ) : listing.entrance_fee_amount ? (
              <>
                <span className="price-caption">{t("listing.entranceFee")}</span>
                <span className="price-value">
                  {new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 0 })
                    .format(Number(listing.entrance_fee_amount))} {listing.entrance_fee_currency}
                </span>
              </>
            ) : (
              <span className="price-caption">{t("listing.noFee")}</span>
            )}
          </div>
          <span className="card-updated">{t("listing.updated", { date })}</span>
        </div>
      </div>
    </article>
  );
}
