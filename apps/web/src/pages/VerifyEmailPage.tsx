import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ApiError, apiRequest } from "../api";

export default function VerifyEmailPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [isVerified, setIsVerified] = useState(false);
  const token = new URLSearchParams(location.hash.slice(1)).get("token");

  async function verifyEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsSubmitting(true);
    try {
      if (!token) {
        setMessage(t("auth.verificationLinkInvalid"));
        return;
      }
      await apiRequest("/auth/verify-email", {
        method: "POST",
        body: JSON.stringify({ token }),
      });
      setIsVerified(true);
      navigate(location.pathname, { replace: true });
    } catch (cause) {
      setMessage(cause instanceof ApiError && cause.code === "VERIFICATION_TOKEN_INVALID"
        ? t("auth.verificationLinkInvalid")
        : cause instanceof Error ? cause.message : t("auth.errorGeneric"));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="auth-page page-width">
      <section className="state-card verify-email-card">
        <p className="eyebrow">{t("auth.verifyEyebrow")}</p>
        <h1>{t(isVerified ? "auth.verificationComplete" : "auth.verifyTitle")}</h1>
        {!isVerified && <p>{t("auth.verifyIntro")}</p>}
        {message && <p className="form-message" role="alert">{message}</p>}
        {isVerified ? (
          <Link className="button button-primary" to="/sign-in">{t("auth.submitSignIn")}</Link>
        ) : (
          <form onSubmit={verifyEmail}>
            <button className="button button-primary" type="submit" disabled={isSubmitting || !token}>
              {t(isSubmitting ? "common.loading" : "auth.verifyButton")}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
