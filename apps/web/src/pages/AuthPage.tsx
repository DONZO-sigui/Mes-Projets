import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { ApiError, apiRequest, type Locale } from "../api";

export default function AuthPage() {
  const { t, i18n } = useTranslation();
  const { signIn, register } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isRegister = location.pathname === "/register";
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [accountType, setAccountType] = useState<"traveler" | "owner">("traveler");
  const [displayName, setDisplayName] = useState("");
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [registrationSent, setRegistrationSent] = useState(false);
  const [resendNotice, setResendNotice] = useState("");

  function changeLanguage(language: "fr" | "en") {
    void i18n.changeLanguage(language);
  }

  async function resendVerification() {
    setError("");
    setResendNotice("");
    setIsResending(true);
    try {
      await apiRequest("/auth/resend-verification", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setResendNotice(t("auth.verificationResent"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("auth.errorGeneric"));
    } finally {
      setIsResending(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setResendNotice("");
    setIsSubmitting(true);
    try {
      if (isRegister) {
        if (!acceptedPrivacy) {
          setError(t("auth.privacyRequired"));
          return;
        }
        await register({
          email,
          ...(phone ? { phone } : {}),
          password,
          accountType,
          ...(accountType === "owner" ? { displayName } : {}),
          preferredLocale: i18n.language as Locale,
          acceptedPrivacyNotice: true,
          privacyNoticeVersion: "1.0",
        });
        setRegistrationSent(true);
        return;
      } else {
        await signIn(email, password);
      }
      navigate("/account", { replace: true });
    } catch (cause) {
      setError(cause instanceof ApiError && cause.code === "EMAIL_NOT_VERIFIED"
        ? t("auth.emailNotVerified")
        : cause instanceof Error ? cause.message : t("auth.errorGeneric"));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="auth-page page-width">
      <div className="auth-card">
        <div className="auth-accent">
          <img
            className="auth-beach-photo"
            src="/images/auth/conakry-beach.webp"
            alt={t("auth.beachImageAlt")}
            width={1280}
            height={960}
            fetchPriority="high"
          />
          <div className="auth-image-credit">
            <span>{t("auth.beachCredit")} · CC BY-SA 2.0</span>
          </div>
        </div>
        <div className="auth-form-wrap">
          <div className="auth-language-switch language-switch" role="group" aria-label={t("nav.language")}>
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
          <p className="eyebrow">{t(isRegister ? "auth.registerEyebrow" : "auth.signInEyebrow")}</p>
          <h1>{t(isRegister ? "auth.registerTitle" : "auth.signInTitle")}</h1>
          <p className="auth-intro">{t(isRegister ? "auth.registerIntro" : "auth.signInIntro")}</p>
          {registrationSent ? (
            <div className="verification-pending" role="status">
              <p>{t("auth.verificationSent", { email })}</p>
              <button
                className="button button-secondary button-wide"
                type="button"
                disabled={isResending}
                onClick={() => void resendVerification()}
              >{t(isResending ? "auth.resendingVerification" : "auth.resendVerification")}</button>
              {resendNotice && <p>{resendNotice}</p>}
            </div>
          ) : (
          <form className="stack-form" onSubmit={submit}>
            {isRegister ? (
              <>
                <label className="field-label">
                  <span>{t("auth.email")}</span>
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </label>
                <label className="field-label">
                  <span>{t("auth.phoneContact")}</span>
                  <input
                    type="tel"
                    autoComplete="tel"
                    maxLength={16}
                    pattern="\\+[1-9][0-9]{7,14}"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                  />
                </label>
                <label className="field-label">
                  <span>{t("auth.accountType")}</span>
                  <select
                    value={accountType}
                    onChange={(event) => setAccountType(event.target.value as "traveler" | "owner")}
                  >
                    <option value="traveler">{t("auth.traveler")}</option>
                    <option value="owner">{t("auth.owner")}</option>
                  </select>
                </label>
                {accountType === "owner" && (
                  <label className="field-label">
                    <span>{t("auth.displayName")}</span>
                    <input
                      type="text"
                      autoComplete="organization"
                      required
                      minLength={2}
                      maxLength={120}
                      value={displayName}
                      onChange={(event) => setDisplayName(event.target.value)}
                    />
                  </label>
                )}
              </>
            ) : (
              <label className="field-label">
                <span>{t("auth.email")}</span>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
            )}
            <label className="field-label">
              <span>{t("auth.password")}</span>
              <input
                type="password"
                autoComplete={isRegister ? "new-password" : "current-password"}
                required
                minLength={isRegister ? 12 : 1}
                maxLength={128}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              {isRegister && <small>{t("auth.passwordHint")}</small>}
            </label>
            {isRegister && (
              <label className="checkbox-label privacy-check">
                <input
                  type="checkbox"
                  checked={acceptedPrivacy}
                  onChange={(event) => setAcceptedPrivacy(event.target.checked)}
                />
                <span>{t("auth.privacyNotice")} <Link to="/privacy">{t("auth.privacyLink")}</Link></span>
              </label>
            )}
            <button className="button button-primary button-wide" type="submit" disabled={isSubmitting}>
              {t(isSubmitting
                ? (isRegister ? "auth.submittingRegister" : "auth.submittingSignIn")
                : (isRegister ? "auth.submitRegister" : "auth.submitSignIn"))}
            </button>
          </form>
          )}
          {error && <p className="form-message" role="alert">{error}</p>}
          {!isRegister && (
            <div className="auth-resend">
              <button type="button" className="text-button" disabled={isResending || !email} onClick={() => void resendVerification()}>
                {t(isResending ? "auth.resendingVerification" : "auth.resendVerification")}
              </button>
              {resendNotice && <p role="status">{resendNotice}</p>}
            </div>
          )}
          <Link className="auth-switch" to={isRegister ? "/sign-in" : "/register"}>
            {t(isRegister ? "auth.switchToSignIn" : "auth.switchToRegister")}
          </Link>
        </div>
      </div>
    </main>
  );
}
