import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./locales/en.json";
import fr from "./locales/fr.json";

const storedLocale = localStorage.getItem("vg-locale");
const preferredLocale = storedLocale === "en" || storedLocale === "fr"
  ? storedLocale
  : navigator.language.toLowerCase().startsWith("en")
    ? "en"
    : "fr";

document.documentElement.lang = preferredLocale;

void i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      fr: { translation: fr },
    },
    lng: preferredLocale,
    fallbackLng: "fr",
    interpolation: { escapeValue: false },
  });

i18n.on("languageChanged", (language) => {
  if (language === "en" || language === "fr") {
    localStorage.setItem("vg-locale", language);
    document.documentElement.lang = language;
  }
});

export default i18n;
