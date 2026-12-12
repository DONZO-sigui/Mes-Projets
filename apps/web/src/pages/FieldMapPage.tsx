import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  CircleMarker,
  MapContainer,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import {
  type FieldMapCategory,
  type FieldPlace,
  guineaTourismQuery,
  parseFieldPlaces,
} from "../lib/field-map-data";

const overpassUrls = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];
const guineanCenter: [number, number] = [10.4, -10.8];
const fieldCategories: FieldMapCategory[] = ["hotel", "beach", "tourism"];
const markerColors: Record<FieldMapCategory, string> = {
  hotel: "#1d6657",
  beach: "#168a9a",
  tourism: "#c36740",
};

function PlaceFocus({ place }: { place: FieldPlace | null }) {
  const map = useMap();

  useEffect(() => {
    if (place) {
      map.flyTo([place.latitude, place.longitude], Math.max(map.getZoom(), 12), { duration: 0.6 });
    }
  }, [map, place]);

  return null;
}

export default function FieldMapPage() {
  const { t } = useTranslation();
  const [places, setPlaces] = useState<FieldPlace[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<FieldPlace | null>(null);
  const [activeCategories, setActiveCategories] = useState<FieldMapCategory[]>(fieldCategories);
  const [filterText, setFilterText] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadId, setReloadId] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function loadPlaces() {
      setIsLoading(true);
      setError(null);
      let lastError: unknown;
      for (const url of overpassUrls) {
        try {
          const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
            body: new URLSearchParams({ data: guineaTourismQuery }),
            signal: controller.signal,
          });
          if (!response.ok || !response.headers.get("content-type")?.includes("json")) {
            throw new Error(`Overpass returned HTTP ${response.status} with an invalid response type.`);
          }
          setPlaces(parseFieldPlaces(await response.json()));
          if (!controller.signal.aborted) setIsLoading(false);
          return;
        } catch (cause) {
          if (controller.signal.aborted) return;
          lastError = cause;
        }
      }
      if (!controller.signal.aborted) {
        console.error("Échec du chargement des données OpenStreetMap.", lastError);
        setError(t("fieldMap.loadError"));
      }
      if (!controller.signal.aborted) setIsLoading(false);
    }

    void loadPlaces();
    return () => controller.abort();
  }, [reloadId, t]);

  const visiblePlaces = useMemo(() => {
    const normalizedFilter = filterText.trim().toLocaleLowerCase();
    return places.filter((place) =>
      activeCategories.includes(place.category)
      && (!normalizedFilter
        || `${place.name ?? ""} ${place.locality ?? ""}`.toLocaleLowerCase().includes(normalizedFilter)),
    );
  }, [activeCategories, filterText, places]);

  const counts = useMemo(() => ({
    hotel: places.filter((place) => place.category === "hotel").length,
    beach: places.filter((place) => place.category === "beach").length,
    tourism: places.filter((place) => place.category === "tourism").length,
  }), [places]);

  const toggleCategory = useCallback((category: FieldMapCategory) => {
    setActiveCategories((current) => current.includes(category)
      ? current.filter((value) => value !== category)
      : [...current, category]);
  }, []);

  return (
    <main className="field-map-page page-width">
      <header className="field-map-heading">
        <div>
          <p className="eyebrow">{t("fieldMap.eyebrow")}</p>
          <h1>{t("fieldMap.title")}</h1>
          <p className="section-intro">{t("fieldMap.intro")}</p>
        </div>
        <p className="field-map-disclaimer">{t("fieldMap.disclaimer")}</p>
      </header>

      <section className="field-map-controls" aria-label={t("fieldMap.filters")}>
        <div className="field-map-categories">
          {fieldCategories.map((category) => (
            <button
              className={`field-map-filter${activeCategories.includes(category) ? " is-active" : ""}`}
              type="button"
              key={category}
              aria-pressed={activeCategories.includes(category)}
              onClick={() => toggleCategory(category)}
            >
              <span className="field-map-dot" style={{ backgroundColor: markerColors[category] }} />
              {t(`fieldMap.categories.${category}`)}
              <span className="field-map-count">{counts[category]}</span>
            </button>
          ))}
        </div>
        <label className="field-map-search">
          <span>{t("fieldMap.searchLabel")}</span>
          <input
            type="search"
            value={filterText}
            onChange={(event) => setFilterText(event.target.value)}
            placeholder={t("fieldMap.searchPlaceholder")}
          />
        </label>
      </section>

      {error && (
        <div className="field-map-error" role="alert">
          <div>
            <p>{error}</p>
            <a href={`https://overpass-turbo.eu/?Q=${encodeURIComponent(guineaTourismQuery)}`} target="_blank" rel="noreferrer">
              {t("fieldMap.openInTurbo")}
            </a>
          </div>
          <button className="button button-secondary" type="button" onClick={() => setReloadId((value) => value + 1)}>
            {t("fieldMap.retry")}
          </button>
        </div>
      )}
      {isLoading && <p className="field-map-status" role="status">{t("fieldMap.loading")}</p>}

      <div className="field-map-layout">
        <div className="field-map-canvas" aria-label={t("fieldMap.mapLabel")}>
          <MapContainer
            center={guineanCenter}
            zoom={6}
            minZoom={5}
            maxZoom={18}
            scrollWheelZoom={false}
            maxBounds={[[6.5, -16], [13.5, -6.5]]}
            maxBoundsViscosity={0.75}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <PlaceFocus place={selectedPlace} />
            {visiblePlaces.map((place) => (
              <CircleMarker
                key={place.id}
                center={[place.latitude, place.longitude]}
                radius={selectedPlace?.id === place.id ? 9 : 6}
                pathOptions={{
                  color: "#fff",
                  weight: 2,
                  fillColor: markerColors[place.category],
                  fillOpacity: 0.95,
                }}
                eventHandlers={{ click: () => setSelectedPlace(place) }}
              >
                <Popup>
                  <div className="field-map-popup">
                    <strong>{place.name ?? t("fieldMap.unnamed")}</strong>
                    <span>{t(`fieldMap.categories.${place.category}`)}</span>
                    {place.locality && <span>{place.locality}</span>}
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${place.latitude},${place.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                    >{t("fieldMap.directions")}</a>
                  </div>
                </Popup>
              </CircleMarker>
            ))}
          </MapContainer>
        </div>

        <aside className="field-map-list" aria-label={t("fieldMap.placesLabel")}>
          <div className="field-map-list-heading">
            <h2>{t("fieldMap.placesTitle")}</h2>
            <span>{t("fieldMap.placesCount", { count: visiblePlaces.length })}</span>
          </div>
          {visiblePlaces.length === 0 && !isLoading ? (
            <p className="field-map-empty">{error ? t("fieldMap.noPlacesAfterError") : t("fieldMap.noPlaces")}</p>
          ) : (
            <ul>
              {visiblePlaces.map((place) => (
                <li key={place.id}>
                  <button
                    className={`field-map-place${selectedPlace?.id === place.id ? " is-selected" : ""}`}
                    type="button"
                    onClick={() => setSelectedPlace(place)}
                  >
                    <span className="field-map-dot" style={{ backgroundColor: markerColors[place.category] }} />
                    <span className="field-map-place-copy">
                      <strong>{place.name ?? t("fieldMap.unnamed")}</strong>
                      <small>{place.locality ?? t(`fieldMap.categories.${place.category}`)}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>

      <p className="field-map-attribution">
        {t("fieldMap.attribution")}{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>
        {" · "}
        <a href="https://overpass-api.de/" target="_blank" rel="noreferrer">Overpass API</a>
      </p>
    </main>
  );
}
