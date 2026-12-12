import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { ListingDetailData } from "../api";

type ContactChannel = "email" | "whatsapp";

interface BookingRequestFormProps {
  listing: Pick<ListingDetailData, "name" | "slug" | "contacts">;
}

function localDateValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function BookingRequestForm({ listing }: BookingRequestFormProps) {
  const { t } = useTranslation();
  const ownerChannels = listing.contacts.filter(
    (contact): contact is typeof contact & { type: ContactChannel } =>
      contact.type === "email" || contact.type === "whatsapp",
  );
  const today = localDateValue(new Date());
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guestCount, setGuestCount] = useState("1");
  const [travelerName, setTravelerName] = useState("");
  const [replyChannel, setReplyChannel] = useState<ContactChannel>("email");
  const [replyContact, setReplyContact] = useState("");
  const [ownerChannel, setOwnerChannel] = useState<ContactChannel>(
    ownerChannels[0]?.type ?? "whatsapp",
  );
  const [error, setError] = useState("");
  const [requestHref, setRequestHref] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setRequestHref("");

    if (checkOut <= checkIn) {
      setError(t("booking.dateOrder"));
      return;
    }

    const destination = ownerChannels.find((contact) => contact.type === ownerChannel);
    if (!destination) {
      setError(t("booking.noContact"));
      return;
    }

    const message = t("booking.message", {
      listing: listing.name,
      url: `${window.location.origin}/places/${encodeURIComponent(listing.slug)}`,
      checkIn,
      checkOut,
      guests: guestCount,
      travelerName,
      replyContact,
    });

    if (destination.type === "whatsapp") {
      const phone = destination.value.replace(/\D/g, "");
      const params = new URLSearchParams({ text: message });
      setRequestHref(`https://wa.me/${phone}?${params.toString()}`);
      return;
    }

    const subject = t("booking.emailSubject", { listing: listing.name });
    const params = new URLSearchParams({ subject, body: message });
    setRequestHref(`mailto:${destination.value}?${params.toString()}`);
  }

  return (
    <section className="booking-request" aria-labelledby="booking-request-title">
      <div className="booking-request-heading">
        <h2 id="booking-request-title">{t("booking.title")}</h2>
        <p>{t("booking.intro")}</p>
      </div>
      <p className="booking-request-notice">{t("booking.notConfirmed")}</p>
      <form className="booking-request-form" onSubmit={submit} onChange={() => setRequestHref("")}>
        <div className="booking-request-dates">
          <label className="field-label">
            <span>{t("booking.checkIn")}</span>
            <input
              type="date"
              required
              min={today}
              value={checkIn}
              onChange={(event) => setCheckIn(event.target.value)}
            />
          </label>
          <label className="field-label">
            <span>{t("booking.checkOut")}</span>
            <input
              type="date"
              required
              min={checkIn > today ? checkIn : today}
              value={checkOut}
              onChange={(event) => setCheckOut(event.target.value)}
              onInvalid={(event) => {
                if (checkIn && event.currentTarget.value && event.currentTarget.value <= checkIn) {
                  setError(t("booking.dateOrder"));
                }
              }}
            />
          </label>
        </div>
        <label className="field-label">
          <span>{t("booking.guestCount")}</span>
          <input
            type="number"
            min="1"
            step="1"
            required
            value={guestCount}
            onChange={(event) => setGuestCount(event.target.value)}
          />
        </label>
        <label className="field-label">
          <span>{t("booking.travelerName")}</span>
          <input
            type="text"
            autoComplete="name"
            maxLength={120}
            required
            value={travelerName}
            onChange={(event) => setTravelerName(event.target.value)}
          />
        </label>
        <label className="field-label">
          <span>{t("booking.replyMethod")}</span>
          <select
            value={replyChannel}
            onChange={(event) => {
              setReplyChannel(event.target.value as ContactChannel);
              setReplyContact("");
            }}
          >
            <option value="email">{t("listing.email")}</option>
            <option value="whatsapp">{t("listing.whatsapp")}</option>
          </select>
        </label>
        <label className="field-label">
          <span>{t(replyChannel === "email" ? "booking.replyEmail" : "booking.replyPhone")}</span>
          <input
            type={replyChannel === "email" ? "email" : "tel"}
            autoComplete={replyChannel === "email" ? "email" : "tel"}
            maxLength={replyChannel === "email" ? 254 : 16}
            pattern={replyChannel === "whatsapp" ? "\\+[1-9][0-9]{7,14}" : undefined}
            required
            value={replyContact}
            onChange={(event) => setReplyContact(event.target.value)}
          />
          {replyChannel === "whatsapp" && <small>{t("booking.phoneHint")}</small>}
        </label>
        {ownerChannels.length > 1 && (
          <label className="field-label">
            <span>{t("booking.sendTo")}</span>
            <select
              value={ownerChannel}
              onChange={(event) => setOwnerChannel(event.target.value as ContactChannel)}
            >
              {ownerChannels.map((contact) => (
                <option key={contact.type} value={contact.type}>{t(`listing.${contact.type}`)}</option>
              ))}
            </select>
          </label>
        )}
        {error && <p className="form-message" role="alert">{error}</p>}
        <button className="button button-primary button-wide" type="submit">
          {t("booking.prepareRequest")}
        </button>
      </form>
      {requestHref && (
        <div className="booking-request-ready" role="status">
          <p>{t("booking.readyNotice")}</p>
          <a className="button button-secondary button-wide" href={requestHref} target="_blank" rel="noreferrer">
            {t("booking.continueTo", { channel: t(`listing.${ownerChannel}`) })}
          </a>
        </div>
      )}
      <p className="booking-request-privacy">{t("booking.privacyNotice")}</p>
    </section>
  );
}
