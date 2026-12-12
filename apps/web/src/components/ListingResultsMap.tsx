import { useEffect, useMemo, useState } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { ListingCardData } from "../api";
import "leaflet/dist/leaflet.css";

const guineaCenter: [number, number] = [10.4, -10.8];
const markerColors: Record<ListingCardData["type"], string> = {
  hotel: "#1d6657",
  apartment: "#c36740",
  beach: "#168a9a",
};

type MappableListing = ListingCardData & { latitude: number; longitude: number };

function hasExactLocation(
  listing: ListingCardData,
): listing is MappableListing {
  return listing.location_precision === "exact"
    && listing.latitude !== null
    && listing.longitude !== null
    && Number.isFinite(listing.latitude)
    && Number.isFinite(listing.longitude)
    && Math.abs(listing.latitude) <= 90
    && Math.abs(listing.longitude) <= 180;
}

function FitMapToListings({ listings }: { listings: MappableListing[] }) {
  const map = useMap();

  useEffect(() => {
    if (listings.length === 0) {
      map.setView(guineaCenter, 6);
      return;
    }

    const coordinates: [number, number][] = listings.map((listing) => [
      listing.latitude,
      listing.longitude,
    ]);
    if (coordinates.length === 1) {
      map.setView(coordinates[0]!, 12);
      return;
    }
    map.fitBounds(coordinates, { padding: [36, 36], maxZoom: 12 });
  }, [listings, map]);

  return null;
}

export function ListingResultsMap({ listings }: { listings: ListingCardData[] }) {
  const { t } = useTranslation();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const mappableListings = useMemo(
    () => listings.filter(hasExactLocation),
    [listings],
  );

  return (
    <section className="explorer-map-view">
      <p className="explorer-map-note">
        {mappableListings.length > 0
          ? t("results.mapPrecisionNote")
          : t("results.mapNoExactLocations")}
      </p>
      <div className="explorer-map-canvas" role="region" aria-label={t("results.mapLabel")}>
        <MapContainer
          center={guineaCenter}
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
          <FitMapToListings listings={mappableListings} />
          {mappableListings.map((listing) => (
            <CircleMarker
              key={listing.id}
              center={[listing.latitude, listing.longitude]}
              radius={selectedId === listing.id ? 9 : 6}
              pathOptions={{
                color: "#fff",
                weight: 2,
                fillColor: markerColors[listing.type],
                fillOpacity: 0.95,
              }}
              eventHandlers={{ click: () => setSelectedId(listing.id) }}
            >
              <Popup>
                <div className="listing-map-popup">
                  <strong>{listing.name}</strong>
                  <span>{t(`search.${listing.type}`)}</span>
                  <span>{listing.city}, {listing.region}</span>
                  <Link to={`/places/${listing.slug}`}>{t("listing.details")}</Link>
                </div>
              </Popup>
            </CircleMarker>
          ))}
        </MapContainer>
      </div>
    </section>
  );
}
