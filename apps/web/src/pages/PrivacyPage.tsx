import { useTranslation } from "react-i18next";

export default function PrivacyPage() {
  const { t } = useTranslation();
  return (
    <main className="page-width privacy-page">
      <p className="eyebrow">{t("privacy.eyebrow")}</p>
      <h1>{t("privacy.title")}</h1>
      <p className="privacy-lead">{t("privacy.lead")}</p>
      <section><h2>{t("privacy.dataTitle")}</h2><p>{t("privacy.dataText")}</p></section>
      <section><h2>{t("privacy.useTitle")}</h2><p>{t("privacy.useText")}</p></section>
      <section><h2>{t("privacy.rightsTitle")}</h2><p>{t("privacy.rightsText")}</p></section>
    </main>
  );
}
