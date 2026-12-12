import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../auth";

export function SiteHeader() {
  const { t, i18n } = useTranslation();
  const { user, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const dashboardPath = user?.roles.includes("admin")
    ? "/admin"
    : user?.roles.includes("owner")
      ? "/owner"
      : "/account";

  function changeLanguage(language: "fr" | "en") {
    void i18n.changeLanguage(language);
  }

  return (
    <header className="site-header">
      <div className="header-inner">
        <Link className="brand" to="/" aria-label={t("brand")} onClick={() => setMenuOpen(false)}>
          <span className="brand-mark" aria-hidden="true">V</span>
          <span>{t("brand")}</span>
        </Link>
        {user ? (
          <>
            <button
              className="menu-toggle"
              type="button"
              aria-label={t("nav.menu")}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span />
              <span />
            </button>
            <nav className={`main-nav${menuOpen ? " is-open" : ""}`} aria-label={t("nav.explore")}>
              <NavLink to="/results" onClick={() => setMenuOpen(false)}>{t("nav.explore")}</NavLink>
              {(user.roles.includes("owner") || user.roles.includes("admin")) && (
                <NavLink to="/field-map" onClick={() => setMenuOpen(false)}>{t("nav.fieldMap")}</NavLink>
              )}
              {user.roles.includes("owner") && (
                <NavLink to="/owner" onClick={() => setMenuOpen(false)}>{t("nav.owner")}</NavLink>
              )}
              {user.roles.includes("admin") && (
                <NavLink to="/admin" onClick={() => setMenuOpen(false)}>{t("nav.admin")}</NavLink>
              )}
              <NavLink className="nav-account" to={dashboardPath} onClick={() => setMenuOpen(false)}>
                {t("nav.account")}
              </NavLink>
              <button className="nav-logout" type="button" onClick={signOut}>{t("nav.signOut")}</button>
              <div className="language-switch" role="group" aria-label={t("nav.language")}>
                <button
                  type="button"
                  aria-pressed={i18n.language === "fr"}
                  onClick={() => changeLanguage("fr")}
                >FR</button>
                <span aria-hidden="true">/</span>
                <button
                  type="button"
                  aria-pressed={i18n.language === "en"}
                  onClick={() => changeLanguage("en")}
                >EN</button>
              </div>
            </nav>
          </>
        ) : null}
      </div>
    </header>
  );
}

export function SiteFooter() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();

  function changeLanguage(language: "fr" | "en") {
    void i18n.changeLanguage(language);
  }

  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div>
          <Link className="brand brand-footer" to="/">
            <span className="brand-mark" aria-hidden="true">V</span>
            <span>{t("brand")}</span>
          </Link>
          <p className="footer-tagline">{t("footer.tagline")}</p>
        </div>
        <div className="footer-note">
          <Link to="/results">{t("footer.explore")}</Link>
          {!user && <Link to="/sign-in">{t("nav.signIn")}</Link>}
          <p>{t("footer.about")}</p>
          {!user && (
            <div className="language-switch footer-language" role="group" aria-label={t("nav.language")}>
              <button
                type="button"
                aria-pressed={i18n.language === "fr"}
                onClick={() => changeLanguage("fr")}
              >FR</button>
              <span aria-hidden="true">/</span>
              <button
                type="button"
                aria-pressed={i18n.language === "en"}
                onClick={() => changeLanguage("en")}
              >EN</button>
            </div>
          )}
        </div>
        <small>{t("footer.copyright", { year: new Date().getFullYear() })}</small>
      </div>
    </footer>
  );
}
