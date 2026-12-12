import { I18nextProvider } from "react-i18next";
import { MemoryRouter, useLocation } from "react-router-dom";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import i18n from "../src/i18n";
import { SearchForm } from "../src/components/SearchForm";

function LocationProbe() {
  const location = useLocation();
  return <output aria-label="location">{`${location.pathname}${location.search}`}</output>;
}

function renderSearchForm(initialParams = new URLSearchParams()) {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <SearchForm metadata={null} initialParams={initialParams} />
        <LocationProbe />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

describe("SearchForm", () => {
  afterEach(cleanup);

  it("affiche une erreur lorsque les deux dates ne sont pas fournies", () => {
    i18n.changeLanguage("fr");
    renderSearchForm();

    fireEvent.change(screen.getByLabelText("Arrivée"), { target: { value: "2026-12-20" } });
    fireEvent.click(screen.getByRole("button", { name: "Rechercher" }));

    expect(screen.getByRole("alert").textContent).toContain("Veuillez choisir les deux dates.");
  });

  it("génère une recherche avec les dates et le budget", () => {
    i18n.changeLanguage("en");
    renderSearchForm();

    fireEvent.change(screen.getByLabelText("Check-in"), { target: { value: "2026-12-20" } });
    fireEvent.change(screen.getByLabelText("Check-out"), { target: { value: "2026-12-23" } });
    fireEvent.change(screen.getByLabelText("Min budget"), { target: { value: "100000" } });
    fireEvent.change(screen.getByLabelText("Max budget"), { target: { value: "300000" } });
    fireEvent.change(screen.getByLabelText("Rate"), { target: { value: "night" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    const location = screen.getByLabelText("location").textContent ?? "";
    expect(location).toContain("/results?");
    expect(location).toContain("checkIn=2026-12-20");
    expect(location).toContain("checkOut=2026-12-23");
    expect(location).toContain("minPrice=100000");
    expect(location).toContain("priceUnit=night");
  });
});
