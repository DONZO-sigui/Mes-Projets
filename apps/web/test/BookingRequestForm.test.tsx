import { I18nextProvider } from "react-i18next";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import i18n from "../src/i18n";
import { BookingRequestForm } from "../src/components/BookingRequestForm";

function futureDate(offsetDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function renderRequestForm(contact: { type: "email" | "whatsapp"; value: string }) {
  return render(
    <I18nextProvider i18n={i18n}>
      <BookingRequestForm
        listing={{
          name: "Hôtel de test",
          slug: "hotel-de-test",
          contacts: [contact],
        }}
      />
    </I18nextProvider>,
  );
}

async function fillRequestForm(replyMethod = "email") {
  fireEvent.change(screen.getByLabelText("Date d’arrivée"), { target: { value: futureDate(5) } });
  fireEvent.change(screen.getByLabelText("Date de départ"), { target: { value: futureDate(8) } });
  fireEvent.change(screen.getByLabelText("Nombre de voyageurs"), { target: { value: "2" } });
  fireEvent.change(screen.getByLabelText("Votre nom"), { target: { value: "Awa Touré" } });
  if (replyMethod === "whatsapp") {
    fireEvent.change(screen.getByLabelText("Comment le propriétaire peut-il vous répondre ?"), {
      target: { value: "whatsapp" },
    });
    fireEvent.change(await screen.findByLabelText(/Votre numéro WhatsApp/), {
      target: { value: "+224620000000" },
    });
  } else {
    fireEvent.change(screen.getByLabelText("Votre adresse e-mail"), {
      target: { value: "voyageuse@example.test" },
    });
  }
}

describe("BookingRequestForm", () => {
  afterEach(cleanup);

  it("prépare un message WhatsApp avec les dates et les voyageurs", async () => {
    await i18n.changeLanguage("fr");
    renderRequestForm({ type: "whatsapp", value: "+224622000000" });
    await fillRequestForm("whatsapp");
    fireEvent.click(screen.getByRole("button", { name: "Préparer ma demande" }));

    const link = screen.getByRole("link", { name: "Continuer dans WhatsApp" });
    const target = new URL(link.getAttribute("href") ?? "");
    const message = target.searchParams.get("text") ?? "";

    expect(target.hostname).toBe("wa.me");
    expect(target.pathname).toBe("/224622000000");
    expect(message).toContain("Hôtel de test");
    expect(message).toContain("Voyageurs : 2");
    expect(message).toContain("Cette demande reste à confirmer.");
  });

  it("prépare un e-mail au propriétaire sans envoyer la demande automatiquement", async () => {
    await i18n.changeLanguage("fr");
    renderRequestForm({ type: "email", value: "hotel@example.test" });
    await fillRequestForm();
    fireEvent.click(screen.getByRole("button", { name: "Préparer ma demande" }));

    const link = screen.getByRole("link", { name: "Continuer dans E-mail" });
    expect(link.getAttribute("href")).toContain("mailto:hotel@example.test?");
    expect(screen.getByRole("status").textContent).toContain("vérifiez puis envoyez-le");
  });

  it("refuse une date de départ antérieure à la date d’arrivée", async () => {
    await i18n.changeLanguage("fr");
    renderRequestForm({ type: "email", value: "hotel@example.test" });
    fireEvent.change(screen.getByLabelText("Date d’arrivée"), { target: { value: futureDate(8) } });
    fireEvent.change(screen.getByLabelText("Date de départ"), { target: { value: futureDate(5) } });
    fireEvent.change(screen.getByLabelText("Nombre de voyageurs"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Votre nom"), { target: { value: "Awa Touré" } });
    fireEvent.change(screen.getByLabelText("Votre adresse e-mail"), {
      target: { value: "voyageuse@example.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Préparer ma demande" }));

    expect(screen.getByRole("alert").textContent).toBe(
      "La date de départ doit être postérieure à la date d’arrivée.",
    );
    expect(screen.queryByRole("link", { name: "Continuer dans E-mail" })).toBeNull();
  });
});
