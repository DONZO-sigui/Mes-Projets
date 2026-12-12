import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useAuth } from "../auth";
import { DashboardBackdrop } from "../components/DashboardBackdrop";

export default function AccountPage() {
  const { t } = useTranslation();
  const { user, signOut, restoreError } = useAuth();

  return (
    <main className="page-width account-page dashboard-page">
      <DashboardBackdrop />
      <p className="eyebrow">{t("nav.account")}</p>
      <h1>{t("account.title")}</h1>
      {restoreError && <p className="form-message" role="alert">{restoreError}</p>}
      {user && (
        <div className="account-card">
          <p>{user.email ?? user.phone}</p>
          <p>{t("account.role", { role: user.roles.join(", ") })}</p>
          <div className="account-actions">
            {user.roles.includes("owner") && <Link className="button button-secondary" to="/owner">{t("nav.owner")}</Link>}
            {user.roles.includes("admin") && <Link className="button button-secondary" to="/admin">{t("nav.admin")}</Link>}
            <button className="button button-primary" type="button" onClick={signOut}>{t("nav.signOut")}</button>
          </div>
        </div>
      )}
    </main>
  );
}
