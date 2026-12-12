import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiRequest } from "../api";
import { DashboardBackdrop } from "../components/DashboardBackdrop";

interface AdminOwner {
  user_id: string;
  display_name: string;
  verification_status: string;
  email: string | null;
  phone: string | null;
  created_at: string;
}

interface AdminListing {
  id: string;
  slug: string;
  type: string;
  status: string;
  owner_id: string;
  owner_name: string;
  owner_verification_status: string;
  translations: Record<string, { name: string; description: string }>;
}

export default function AdminPage() {
  const { t, i18n } = useTranslation();
  const [owners, setOwners] = useState<AdminOwner[]>([]);
  const [listings, setListings] = useState<AdminListing[]>([]);
  const [ratings, setRatings] = useState<Record<string, string>>({});
  const [rationales, setRationales] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const loadQueue = useCallback(async (signal?: AbortSignal) => {
    const [ownerResult, listingResult] = await Promise.all([
      apiRequest<{ items: AdminOwner[] }>("/admin/owners?status=pending_review&limit=100", { signal }),
      apiRequest<{ items: AdminListing[] }>("/admin/listings?status=pending_review&limit=100", { signal }),
    ]);
    setOwners(ownerResult.items);
    setListings(listingResult.items);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadQueue(controller.signal).catch((cause: unknown) => {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      setError(cause instanceof Error ? cause.message : "");
    });
    return () => controller.abort();
  }, [loadQueue]);

  async function reviewOwner(ownerId: string, status: "verified" | "rejected") {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await apiRequest(`/admin/owners/${ownerId}/verification`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await loadQueue();
      setMessage(t("admin.updated"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "");
    } finally {
      setBusy(false);
    }
  }

  async function reviewListing(listingId: string, action: "approve" | "reject" | "return") {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (action === "approve") {
        const rating = Number(ratings[listingId] ?? "3.5");
        if (!Number.isFinite(rating) || rating < 0 || rating > 5) {
          throw new Error(t("admin.invalidRating"));
        }
        await apiRequest(`/admin/listings/${listingId}/rating`, {
          method: "PUT",
          body: JSON.stringify({ rating, rationale: rationales[listingId] ?? "" }),
        });
      }
      await apiRequest(`/admin/listings/${listingId}/moderation`, {
        method: "PATCH",
        body: JSON.stringify({ action, note: rationales[listingId] ?? "" }),
      });
      await loadQueue();
      setMessage(t("admin.updated"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page-width admin-page dashboard-page">
      <DashboardBackdrop />
      <div className="page-title-row">
        <div>
          <p className="eyebrow">{t("admin.eyebrow")}</p>
          <h1>{t("admin.title")}</h1>
          <p className="section-intro">{t("admin.intro")}</p>
        </div>
      </div>
      {error && <p className="form-message" role="alert">{error}</p>}
      {message && <p className="success-message" role="status">{message}</p>}
      <section className="admin-queue">
        <div className="editor-section-heading">
          <div><p className="eyebrow">01</p><h2>{t("admin.owners")}</h2></div>
          <span className="queue-count">{owners.length}</span>
        </div>
        {owners.length === 0 ? <p className="queue-empty">{t("admin.emptyOwners")}</p> : (
          <div className="admin-cards">
            {owners.map((owner) => (
              <article className="admin-card" key={owner.user_id}>
                <div className="admin-card-heading">
                  <div>
                    <h3>{owner.display_name}</h3>
                    <p>{owner.email ?? owner.phone}</p>
                  </div>
                  <span className="status-pill">{t("admin.ownerStatus", { status: owner.verification_status })}</span>
                </div>
                <div className="admin-actions">
                  <button className="button button-primary" type="button" disabled={busy} onClick={() => void reviewOwner(owner.user_id, "verified")}>
                    {t("admin.ownerVerified")}
                  </button>
                  <button className="button button-secondary" type="button" disabled={busy} onClick={() => void reviewOwner(owner.user_id, "rejected")}>
                    {t("admin.ownerReject")}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="admin-queue">
        <div className="editor-section-heading">
          <div><p className="eyebrow">02</p><h2>{t("admin.listings")}</h2></div>
          <span className="queue-count">{listings.length}</span>
        </div>
        {listings.length === 0 ? <p className="queue-empty">{t("admin.emptyListings")}</p> : (
          <div className="admin-cards">
            {listings.map((listing) => (
              <article className="admin-card" key={listing.id}>
                <div className="admin-card-heading">
                  <div>
                    <p className="eyebrow">{t(`search.${listing.type}`)} · {listing.owner_name}</p>
                    <h3>{listing.translations[i18n.language]?.name || listing.slug}</h3>
                    <p>{t("admin.ownerStatus", { status: listing.owner_verification_status })}</p>
                  </div>
                </div>
                <div className="admin-review-fields">
                  <label className="field-label">
                    <span>{t("admin.rating")}</span>
                    <input
                      type="number"
                      min="0"
                      max="5"
                      step="0.1"
                      value={ratings[listing.id] ?? "3.5"}
                      onChange={(event) => setRatings((current) => ({ ...current, [listing.id]: event.target.value }))}
                    />
                  </label>
                  <label className="field-label">
                    <span>{t("admin.rationale")}</span>
                    <textarea
                      rows={2}
                      maxLength={2000}
                      value={rationales[listing.id] ?? ""}
                      onChange={(event) => setRationales((current) => ({ ...current, [listing.id]: event.target.value }))}
                    />
                  </label>
                </div>
                <div className="admin-actions">
                  <button className="button button-primary" type="button" disabled={busy} onClick={() => void reviewListing(listing.id, "approve")}>
                    {t("admin.approve")}
                  </button>
                  <button className="button button-secondary" type="button" disabled={busy} onClick={() => void reviewListing(listing.id, "reject")}>
                    {t("admin.reject")}
                  </button>
                  <button className="text-button" type="button" disabled={busy} onClick={() => void reviewListing(listing.id, "return")}>
                    {t("admin.return")}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
