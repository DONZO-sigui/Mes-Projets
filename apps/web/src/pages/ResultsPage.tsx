import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { apiRequest, type ListingCardData, withQuery } from "../api";
import { ListingCard } from "../components/ListingCard";
import { SearchForm } from "../components/SearchForm";
import { useMetadata } from "../hooks/useMetadata";

const ListingResultsMap = lazy(() => import("../components/ListingResultsMap").then((module) => ({
  default: module.ListingResultsMap,
})));

interface SearchResponse {
  items: ListingCardData[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  search: { stayDurationDays: number | null; availabilityChecked: false };
}

export default function ResultsPage() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { metadata, error: metadataError } = useMetadata();
  const [response, setResponse] = useState<SearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [minPrice, setMinPrice] = useState(searchParams.get("minPrice") ?? "");
  const [maxPrice, setMaxPrice] = useState(searchParams.get("maxPrice") ?? "");
  const [priceUnit, setPriceUnit] = useState(searchParams.get("priceUnit") ?? "");
  const [minRating, setMinRating] = useState(searchParams.get("minRating") ?? "");
  const [sort, setSort] = useState(searchParams.get("sort") ?? "recommended");
  const [amenities, setAmenities] = useState<string[]>(
    searchParams.get("amenities")?.split(",").filter(Boolean) ?? [],
  );
  const [validationError, setValidationError] = useState("");
  const resultsView = searchParams.get("view") === "map" ? "map" : "list";

  const queryString = useMemo(() => {
    const values: Record<string, string | undefined> = {
      locale: i18n.language,
      region: searchParams.get("region") ?? undefined,
      city: searchParams.get("city") ?? undefined,
      type: searchParams.get("type") ?? undefined,
      checkIn: searchParams.get("checkIn") ?? undefined,
      checkOut: searchParams.get("checkOut") ?? undefined,
      minPrice: searchParams.get("minPrice") ?? undefined,
      maxPrice: searchParams.get("maxPrice") ?? undefined,
      priceUnit: searchParams.get("priceUnit") ?? undefined,
      minRating: searchParams.get("minRating") ?? undefined,
      amenities: searchParams.get("amenities") ?? undefined,
      sort: searchParams.get("sort") ?? "recommended",
      page: searchParams.get("page") ?? "1",
      limit: "12",
    };
    return withQuery(values);
  }, [i18n.language, searchParams]);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    void apiRequest<SearchResponse>(`/listings?${queryString}`, { signal: controller.signal })
      .then(setResponse)
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setError(cause instanceof Error ? cause.message : "");
      });
    return () => controller.abort();
  }, [queryString]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError("");
    if ((minPrice || maxPrice) && !priceUnit) {
      setValidationError(t("search.budgetUnitRequired"));
      return;
    }
    if (minPrice && maxPrice && Number(minPrice) > Number(maxPrice)) {
      setValidationError(t("search.budgetRange"));
      return;
    }
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries({
      minPrice,
      maxPrice,
      priceUnit,
      minRating,
      sort,
      amenities: amenities.join(","),
    })) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    next.set("locale", i18n.language);
    next.delete("page");
    setSearchParams(next);
  }

  function clearFilters() {
    const next = new URLSearchParams();
    for (const key of ["region", "city", "type", "checkIn", "checkOut"]) {
      const value = searchParams.get(key);
      if (value) next.set(key, value);
    }
    if (resultsView === "map") next.set("view", "map");
    next.set("locale", i18n.language);
    setMinPrice("");
    setMaxPrice("");
    setPriceUnit("");
    setMinRating("");
    setSort("recommended");
    setAmenities([]);
    setSearchParams(next);
  }

  function goToPage(page: number) {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(page));
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function changeResultsView(view: "list" | "map") {
    const next = new URLSearchParams(searchParams);
    if (view === "map") next.set("view", "map");
    else next.delete("view");
    setSearchParams(next);
  }

  return (
    <main className="page-width results-page">
      <div className="results-topline">
        <div>
          <p className="eyebrow">{t("results.eyebrow")}</p>
          <h1>{t("results.title")}</h1>
        </div>
      </div>
      <div className="results-search-card">
        <SearchForm
          key={searchParams.toString()}
          metadata={metadata}
          metadataError={metadataError}
          initialParams={searchParams}
          compact
        />
      </div>
      <div className="results-layout">
        <aside className="filter-panel">
          <div className="filter-heading">
            <h2>{t("search.filters")}</h2>
            <button type="button" className="text-button" onClick={clearFilters}>{t("search.clear")}</button>
          </div>
          <form onSubmit={applyFilters}>
            <fieldset className="filter-group">
              <legend>{t("search.budgetMin")} / {t("search.budgetMax")}</legend>
              <div className="price-inputs">
                <label className="field-label">
                  <span>{t("search.budgetMin")}</span>
                  <input type="number" min="0" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} />
                </label>
                <label className="field-label">
                  <span>{t("search.budgetMax")}</span>
                  <input type="number" min="0" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} />
                </label>
              </div>
              <label className="field-label">
                <span>{t("search.priceUnit")}</span>
                <select value={priceUnit} onChange={(event) => setPriceUnit(event.target.value)}>
                  <option value="">{t("search.anyType")}</option>
                  <option value="night">{t("search.perNight")}</option>
                  <option value="month">{t("search.perMonth")}</option>
                </select>
              </label>
            </fieldset>
            <fieldset className="filter-group">
              <legend>{t("search.rating")}</legend>
              <label className="field-label">
                <span>{t("search.rating")}</span>
                <select value={minRating} onChange={(event) => setMinRating(event.target.value)}>
                  <option value="">{t("search.ratingAny")}</option>
                  <option value="3">3+</option>
                  <option value="4">4+</option>
                  <option value="4.5">4.5+</option>
                </select>
              </label>
            </fieldset>
            <fieldset className="filter-group">
              <legend>{t("search.amenities")}</legend>
              <div className="checkbox-list">
                {metadata?.amenities.map((amenity) => (
                  <label className="checkbox-label" key={amenity.code}>
                    <input
                      type="checkbox"
                      checked={amenities.includes(amenity.code)}
                      onChange={(event) => setAmenities((current) => event.target.checked
                        ? [...current, amenity.code]
                        : current.filter((code) => code !== amenity.code))}
                    />
                    <span>{amenity.name}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="field-label filter-group">
              <span>{t("search.sort")}</span>
              <select value={sort} onChange={(event) => setSort(event.target.value)}>
                <option value="recommended">{t("search.recommended")}</option>
                <option value="price_asc">{t("search.priceAsc")}</option>
                <option value="price_desc">{t("search.priceDesc")}</option>
                <option value="updated_desc">{t("search.recent")}</option>
              </select>
            </label>
            {validationError && <p className="form-message" role="alert">{validationError}</p>}
            <button className="button button-primary button-wide" type="submit">{t("search.apply")}</button>
          </form>
        </aside>
        <section className="results-content" aria-live="polite">
          {response && (
            <div className="results-content-toolbar">
              <div className="results-count">
                <p>{t("results.count", { count: response.pagination.total })}</p>
                {response.search.stayDurationDays !== null && (
                  <span>{t("results.stayDuration", { count: response.search.stayDurationDays })}</span>
                )}
              </div>
              {response.pagination.total > 0 && (
                <div className="results-view-switch" role="group" aria-label={t("results.viewLabel")}>
                  <button
                    type="button"
                    aria-pressed={resultsView === "list"}
                    className={resultsView === "list" ? "is-active" : ""}
                    onClick={() => changeResultsView("list")}
                  >{t("results.listView")}</button>
                  <button
                    type="button"
                    aria-pressed={resultsView === "map"}
                    className={resultsView === "map" ? "is-active" : ""}
                    onClick={() => changeResultsView("map")}
                  >{t("results.mapView")}</button>
                </div>
              )}
            </div>
          )}
          {error ? (
            <div className="state-card state-error" role="alert">
              <h2>{t("common.errorTitle")}</h2><p>{error}</p>
            </div>
          ) : !response ? (
            <div className="state-card"><p>{t("common.loading")}</p></div>
          ) : response.items.length === 0 ? (
            <div className="state-card state-empty">
              <span className="empty-sun" aria-hidden="true" />
              <h2>{t("results.emptyTitle")}</h2>
              <p>{t("results.emptyText")}</p>
              <button type="button" className="button button-secondary" onClick={clearFilters}>
                {t("results.clearSearch")}
              </button>
            </div>
          ) : (
            <>
              {resultsView === "map" ? (
                <>
                  <Suspense fallback={<div className="state-card"><p>{t("common.loading")}</p></div>}>
                    <ListingResultsMap listings={response.items} />
                  </Suspense>
                  <div className="listing-grid">
                    {response.items.map((listing) => <ListingCard key={listing.id} listing={listing} />)}
                  </div>
                </>
              ) : (
                <div className="listing-grid">
                  {response.items.map((listing) => <ListingCard key={listing.id} listing={listing} />)}
                </div>
              )}
              {response.pagination.totalPages > 1 && (
                <nav className="pagination" aria-label={t("results.title")}>
                  <button
                    className="button button-secondary"
                    type="button"
                    disabled={response.pagination.page <= 1}
                    onClick={() => goToPage(response.pagination.page - 1)}
                  >{t("results.previous")}</button>
                  <span>{t("results.page", {
                    page: response.pagination.page,
                    total: response.pagination.totalPages,
                  })}</span>
                  <button
                    className="button button-secondary"
                    type="button"
                    disabled={response.pagination.page >= response.pagination.totalPages}
                    onClick={() => goToPage(response.pagination.page + 1)}
                  >{t("results.next")}</button>
                </nav>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
