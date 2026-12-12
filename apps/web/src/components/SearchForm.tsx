import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import type { LocationMetadata } from "../api";

interface SearchFormProps {
  metadata: LocationMetadata | null;
  metadataError?: string | null;
  initialParams?: URLSearchParams;
  compact?: boolean;
}

export function SearchForm({
  metadata,
  metadataError,
  initialParams = new URLSearchParams(),
  compact = false,
}: SearchFormProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [region, setRegion] = useState(initialParams.get("region") ?? "");
  const [city, setCity] = useState(initialParams.get("city") ?? "");
  const [type, setType] = useState(initialParams.get("type") ?? "");
  const [checkIn, setCheckIn] = useState(initialParams.get("checkIn") ?? "");
  const [checkOut, setCheckOut] = useState(initialParams.get("checkOut") ?? "");
  const [minPrice, setMinPrice] = useState(initialParams.get("minPrice") ?? "");
  const [maxPrice, setMaxPrice] = useState(initialParams.get("maxPrice") ?? "");
  const [priceUnit, setPriceUnit] = useState(initialParams.get("priceUnit") ?? "");
  const [validationError, setValidationError] = useState("");

  const cities = metadata?.cities.filter((item) => !region || item.regionSlug === region) ?? [];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError("");
    if (Boolean(checkIn) !== Boolean(checkOut)) {
      setValidationError(t("search.datesRequired"));
      return;
    }
    if (checkIn && checkOut && checkOut <= checkIn) {
      setValidationError(t("search.dateOrder"));
      return;
    }
    if ((minPrice || maxPrice) && !priceUnit) {
      setValidationError(t("search.budgetUnitRequired"));
      return;
    }
    if (minPrice && maxPrice && Number(minPrice) > Number(maxPrice)) {
      setValidationError(t("search.budgetRange"));
      return;
    }
    const query = new URLSearchParams();
    query.set("locale", i18n.language);
    if (region) query.set("region", region);
    if (city) query.set("city", city);
    if (type) query.set("type", type);
    if (checkIn) query.set("checkIn", checkIn);
    if (checkOut) query.set("checkOut", checkOut);
    if (minPrice) query.set("minPrice", minPrice);
    if (maxPrice) query.set("maxPrice", maxPrice);
    if (priceUnit) query.set("priceUnit", priceUnit);
    navigate(`/results?${query.toString()}`);
  }

  return (
    <form className={`search-form${compact ? " search-form-compact" : ""}`} onSubmit={submit}>
      <div className="search-fields">
        <label className="search-field">
          <span>{t("search.destination")}</span>
          <select
            value={region}
            onChange={(event) => {
              setRegion(event.target.value);
              setCity("");
            }}
          >
            <option value="">{t("search.allRegions")}</option>
            {metadata?.regions.map((item) => (
              <option key={item.slug} value={item.slug}>{item.name}</option>
            ))}
          </select>
        </label>
        <label className="search-field">
          <span>{t("search.city")}</span>
          <select value={city} onChange={(event) => setCity(event.target.value)}>
            <option value="">{t("search.allCities")}</option>
            {cities.map((item) => (
              <option key={item.slug} value={item.slug}>{item.name}</option>
            ))}
          </select>
        </label>
        <label className="search-field">
          <span>{t("search.type")}</span>
          <select value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">{t("search.anyType")}</option>
            <option value="hotel">{t("search.hotel")}</option>
            <option value="apartment">{t("search.apartment")}</option>
            <option value="beach">{t("search.beach")}</option>
          </select>
        </label>
        <label className="search-field">
          <span>{t("search.checkIn")}</span>
          <input type="date" value={checkIn} onChange={(event) => setCheckIn(event.target.value)} />
        </label>
        <label className="search-field">
          <span>{t("search.checkOut")}</span>
          <input type="date" value={checkOut} onChange={(event) => setCheckOut(event.target.value)} />
        </label>
        <label className="search-field">
          <span>{t("search.budgetMin")}</span>
          <input type="number" min="0" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} />
        </label>
        <label className="search-field">
          <span>{t("search.budgetMax")}</span>
          <input type="number" min="0" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} />
        </label>
        <label className="search-field">
          <span>{t("search.priceUnit")}</span>
          <select value={priceUnit} onChange={(event) => setPriceUnit(event.target.value)}>
            <option value="">{t("search.selectUnit")}</option>
            <option value="night">{t("search.perNight")}</option>
            <option value="month">{t("search.perMonth")}</option>
          </select>
        </label>
        <button className="button button-primary search-submit" type="submit">
          <span className="search-icon" aria-hidden="true" />
          {t("search.searchButton")}
        </button>
      </div>
      {(validationError || metadataError) && (
        <p className="form-message" role="alert">{validationError || metadataError}</p>
      )}
    </form>
  );
}
