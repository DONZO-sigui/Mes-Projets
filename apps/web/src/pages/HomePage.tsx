import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { apiRequest, type ListingCardData } from "../api";
import { ListingCard } from "../components/ListingCard";
import { SearchForm } from "../components/SearchForm";
import { useMetadata } from "../hooks/useMetadata";

export default function HomePage() {
  const { t, i18n } = useTranslation();
  const { metadata, error: metadataError } = useMetadata();
  const [featured, setFeatured] = useState<ListingCardData[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<{ items: ListingCardData[] }>(
      `/listings?locale=${i18n.language}&limit=3&sort=recommended`,
      { signal: controller.signal },
    )
      .then(({ items }) => setFeatured(items))
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setError(cause instanceof Error ? cause.message : "");
      });
    return () => controller.abort();
  }, [i18n.language]);

  return (
    <main>
      <section className="hero">
        <div className="hero-landscape" aria-hidden="true">
          <span className="hero-sun" />
          <span className="hero-ridge ridge-one" />
          <span className="hero-ridge ridge-two" />
          <span className="hero-water" />
        </div>
        <div className="hero-content page-width">
          <p className="eyebrow eyebrow-light">{t("home.eyebrow")}</p>
          <h1>{t("home.title")}</h1>
          <p className="hero-intro">{t("home.intro")}</p>
          <div className="hero-search-panel">
            <div className="search-panel-heading">
              <span className="search-panel-mark" aria-hidden="true" />
              <div>
                <h2>{t("home.searchTitle")}</h2>
                <p>{t("home.searchHint")}</p>
              </div>
            </div>
            <SearchForm metadata={metadata} metadataError={metadataError} />
          </div>
        </div>
        <span className="hero-coast-label" aria-hidden="true">GUINÉE · 9° 30′ N</span>
      </section>

      <section className="section page-width featured-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{t("home.featuredEyebrow")}</p>
            <h2>{t("home.featuredTitle")}</h2>
            <p className="section-intro">{t("home.featuredIntro")}</p>
          </div>
          <Link className="text-link" to="/results">{t("home.allPlaces")} <span aria-hidden="true">↗</span></Link>
        </div>
        {error ? (
          <p className="form-message" role="alert">{error}</p>
        ) : featured.length > 0 ? (
          <div className="listing-grid">
            {featured.map((listing) => <ListingCard key={listing.id} listing={listing} />)}
          </div>
        ) : (
          <div className="featured-empty">
            <span className="empty-sun" aria-hidden="true" />
            <p>{t("home.featuredIntro")}</p>
          </div>
        )}
      </section>

      <section className="trust-section">
        <div className="page-width trust-inner">
          <div className="trust-copy">
            <p className="eyebrow eyebrow-light">{t("home.trustTitle")}</p>
            <h2>{t("home.trustText")}</h2>
          </div>
          <div className="trust-point">
            <span className="trust-number">01</span>
            <div><h3>{t("home.trustVerified")}</h3><p>{t("home.trustVerifiedText")}</p></div>
          </div>
          <div className="trust-point">
            <span className="trust-number">02</span>
            <div><h3>{t("home.trustLocal")}</h3><p>{t("home.trustLocalText")}</p></div>
          </div>
        </div>
      </section>
    </main>
  );
}
