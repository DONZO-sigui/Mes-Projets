import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./auth";
import { SiteFooter, SiteHeader } from "./components/SiteShell";

const AccountPage = lazy(() => import("./pages/AccountPage"));
const AdminPage = lazy(() => import("./pages/AdminPage"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const VerifyEmailPage = lazy(() => import("./pages/VerifyEmailPage"));
const HomePage = lazy(() => import("./pages/HomePage"));
const ListingDetailPage = lazy(() => import("./pages/ListingDetailPage"));
const FieldMapPage = lazy(() => import("./pages/FieldMapPage"));
const OwnerDashboardPage = lazy(() => import("./pages/OwnerPages"));
const ListingEditorPage = lazy(() => import("./pages/OwnerPages").then((module) => ({
  default: module.ListingEditorPage,
})));
const PrivacyPage = lazy(() => import("./pages/PrivacyPage"));
const ResultsPage = lazy(() => import("./pages/ResultsPage"));

function RequireRole({ role, children }: { role?: string | string[]; children: ReactNode }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  const { t } = useTranslation();

  if (isLoading) {
    return <main className="page-width state-card"><p>{t("common.loading")}</p></main>;
  }
  if (!user) {
    return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;
  }
  if (role && !(Array.isArray(role)
    ? role.some((candidate) => user.roles.includes(candidate))
    : user.roles.includes(role))) {
    return <Navigate to="/account" replace />;
  }
  return children;
}

function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <main className="page-width state-card state-empty not-found-page">
      <span className="empty-sun" aria-hidden="true" />
      <p className="eyebrow">404</p>
      <h1>{t("common.notFoundTitle")}</h1>
      <p>{t("common.notFoundText")}</p>
      <Link className="button button-primary" to="/">{t("common.goHome")}</Link>
    </main>
  );
}

function PageLoading() {
  const { t } = useTranslation();
  return <main className="page-width state-card"><p>{t("common.loading")}</p></main>;
}

export default function App() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const showFooter = !["/sign-in", "/register", "/verify-email"].includes(location.pathname);
  useEffect(() => {
    document.title = t("brand");
    document.querySelector('meta[name="description"]')?.setAttribute("content", t("seo.description"));
  }, [i18n.language, t]);

  return (
    <div className="app-shell">
      <SiteHeader />
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/results" element={<ResultsPage />} />
          <Route path="/places/:slug" element={<ListingDetailPage />} />
          <Route path="/field-map" element={
            <RequireRole role={["owner", "admin"]}><FieldMapPage /></RequireRole>
          } />
          <Route path="/sign-in" element={<AuthPage />} />
          <Route path="/register" element={<AuthPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/account" element={<RequireRole><AccountPage /></RequireRole>} />
          <Route path="/owner" element={<RequireRole role="owner"><OwnerDashboardPage /></RequireRole>} />
          <Route path="/owner/listings/new" element={
            <RequireRole role="owner"><ListingEditorPage /></RequireRole>
          } />
          <Route path="/owner/listings/:listingId" element={
            <RequireRole role="owner"><ListingEditorPage /></RequireRole>
          } />
          <Route path="/admin" element={<RequireRole role="admin"><AdminPage /></RequireRole>} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
      {showFooter && <SiteFooter />}
    </div>
  );
}
