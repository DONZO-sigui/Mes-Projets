export type Locale = "fr" | "en";
export type ListingType = "hotel" | "apartment" | "beach";
export type PriceUnit = "night" | "month";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface LocationMetadata {
  regions: Array<{ slug: string; name: string }>;
  cities: Array<{ id: string; slug: string; name: string; regionSlug: string }>;
  amenities: Array<{ code: string; name: string }>;
}

export interface ListingCardData {
  id: string;
  slug: string;
  type: ListingType;
  name: string;
  description: string;
  neighborhood: string | null;
  latitude: number | null;
  longitude: number | null;
  location_precision: "exact" | "city";
  city: string;
  region: string;
  price_amount: string | null;
  currency: string | null;
  price_unit: PriceUnit | null;
  entrance_fee_amount: string | null;
  entrance_fee_currency: string | null;
  editorial_rating: string | null;
  verified_at: string;
  last_updated_at: string;
  coverPhoto: {
    url: string;
    altText: string;
    variants: Array<{ kind: string; url: string; width: number; height: number }>;
  } | null;
}

export interface ListingDetailData {
  id: string;
  slug: string;
  type: ListingType;
  neighborhood: string | null;
  street_address: string | null;
  latitude: number | null;
  longitude: number | null;
  location_precision: "exact" | "city";
  verified_at: string;
  last_updated_at: string;
  name: string;
  description: string;
  city: string;
  region: string;
  accommodation: {
    priceAmount: number | string | null;
    currency: string;
    priceUnit: PriceUnit | null;
    roomCount: number | null;
    bedroomCount: number | null;
    guestCapacity: number | null;
    checkInConditions: string;
    checkOutConditions: string;
    cancellationConditions: string;
  } | null;
  beach: {
    entranceFeeAmount: number | string | null;
    entranceFeeCurrency: string;
    accessDescription: string;
    onSiteServices: string;
    safetyInformation: string;
    bestSeason: string;
  } | null;
  editorial_rating: number | string | null;
  amenities: Array<{ code: string; name: string }>;
  photos: Array<{
    id: string;
    url: string;
    altText: string;
    width: number;
    height: number;
    variants: Array<{ kind: string; url: string; width: number; height: number }>;
  }>;
  contacts: Array<{ type: "phone" | "whatsapp" | "email"; value: string }>;
}

export interface AuthUser {
  id: string;
  email: string | null;
  phone: string | null;
  preferredLocale: Locale;
  roles: string[];
  ownerVerificationStatus: string | null;
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  const token = sessionStorage.getItem("vg-access-token");
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (init.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`/api/v1${path}`, { ...init, headers });
  if (response.status === 204) {
    throw new Error("Unexpected empty API response.");
  }

  if (!response.headers.get("content-type")?.includes("application/json")) {
    const message = response.ok
      ? "The API returned an unexpected response."
      : response.statusText || "The API request failed.";
    throw new ApiError(message, response.status);
  }

  const payload: unknown = await response.json();
  if (!response.ok) {
    const errorPayload = payload as {
      error?: { message?: unknown; code?: unknown };
    };
    throw new ApiError(
      typeof errorPayload.error?.message === "string"
        ? errorPayload.error.message
        : response.statusText,
      response.status,
      typeof errorPayload.error?.code === "string" ? errorPayload.error.code : undefined,
    );
  }

  return payload as T;
}

export function withQuery(values: Record<string, string | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value) {
      query.set(key, value);
    }
  }
  return query.toString();
}
