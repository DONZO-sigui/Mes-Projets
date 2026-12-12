import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiRequest, type LocationMetadata } from "../api";

export function useMetadata() {
  const { i18n } = useTranslation();
  const [metadata, setMetadata] = useState<LocationMetadata | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    void apiRequest<LocationMetadata>(`/listings/metadata?locale=${i18n.language}`, {
      signal: controller.signal,
    })
      .then(setMetadata)
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") {
          return;
        }
        setError(cause instanceof Error ? cause.message : "");
      });
    return () => controller.abort();
  }, [i18n.language]);

  return { metadata, error };
}
