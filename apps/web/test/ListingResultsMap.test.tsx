import type { ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import i18n from "../src/i18n";
import type { ListingCardData } from "../src/api";

const map = vi.hoisted(() => ({
  setView: vi.fn(),
  fitBounds: vi.fn(),
}));

vi.mock("react-leaflet", () => ({
  MapContainer: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  TileLayer: () => null,
  CircleMarker: ({ children }: { children: ReactNode }) => (
    <div data-testid="listing-marker">{children}</div>
  ),
  Popup: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  useMap: () => map,
}));

import { ListingResultsMap } from "../src/components/ListingResultsMap";

function listing(
  id: string,
  locationPrecision: ListingCardData["location_precision"],
): ListingCardData {
  return {
    id,
    slug: `place-${id}`,
    type: "hotel",
    name: `Place ${id}`,
    description: "Test listing",
    neighborhood: null,
    latitude: 10.4,
    longitude: -10.8,
    location_precision: locationPrecision,
    city: "Conakry",
    region: "Conakry",
    price_amount: null,
    currency: null,
    price_unit: null,
    entrance_fee_amount: null,
    entrance_fee_currency: null,
    editorial_rating: null,
    verified_at: "2026-01-01T00:00:00.000Z",
    last_updated_at: "2026-01-01T00:00:00.000Z",
    coverPhoto: null,
  };
}

describe("ListingResultsMap", () => {
  afterEach(cleanup);

  it("only places listings with an exact published location on the map", async () => {
    await i18n.changeLanguage("fr");
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <ListingResultsMap listings={[listing("exact", "exact"), listing("city", "city")]} />
        </MemoryRouter>
      </I18nextProvider>,
    );

    expect(screen.getAllByTestId("listing-marker")).toHaveLength(1);
    expect(screen.getByText("Place exact")).toBeTruthy();
    expect(screen.queryByText("Place city")).toBeNull();
  });
});
