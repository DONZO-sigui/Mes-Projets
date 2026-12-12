export type FieldMapCategory = "hotel" | "beach" | "tourism";

export interface FieldPlace {
  id: string;
  osmType: "node" | "way" | "relation";
  osmId: number;
  category: FieldMapCategory;
  name: string | null;
  locality: string | null;
  latitude: number;
  longitude: number;
}

interface OverpassElement {
  type?: unknown;
  id?: unknown;
  lat?: unknown;
  lon?: unknown;
  center?: { lat?: unknown; lon?: unknown };
  tags?: Record<string, unknown>;
}

const hotelTypes = new Set(["hotel", "guest_house", "hostel", "motel"]);
const touristTypes = new Set(["attraction", "museum", "viewpoint", "gallery", "theme_park", "zoo"]);
const historicTypes = new Set(["monument", "archaeological_site", "memorial", "fort", "castle", "ruins"]);

export const guineaTourismQuery = `
[out:json][timeout:60];
area["ISO3166-1"="GN"]["admin_level"="2"]->.guinea;
(
  nwr["tourism"~"^(hotel|guest_house|hostel|motel)$"](area.guinea);
  nwr["natural"="beach"](area.guinea);
  nwr["leisure"="beach_resort"](area.guinea);
  nwr["tourism"~"^(attraction|museum|viewpoint|gallery|theme_park|zoo)$"](area.guinea);
  nwr["historic"~"^(monument|archaeological_site|memorial|fort|castle|ruins)$"](area.guinea);
);
out center tags;
`.trim();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function classify(tags: Record<string, unknown>): FieldMapCategory | null {
  const tourism = typeof tags.tourism === "string" ? tags.tourism : "";
  if (hotelTypes.has(tourism)) return "hotel";
  if (tags.natural === "beach" || tags.leisure === "beach_resort") return "beach";
  if (touristTypes.has(tourism) || (typeof tags.historic === "string" && historicTypes.has(tags.historic))) {
    return "tourism";
  }
  return null;
}

export function parseFieldPlaces(payload: unknown): FieldPlace[] {
  if (!isRecord(payload) || !Array.isArray(payload.elements)) {
    throw new Error("La réponse cartographique est invalide.");
  }

  const places = new Map<string, FieldPlace>();
  for (const candidate of payload.elements) {
    if (!isRecord(candidate)) continue;
    const element = candidate as OverpassElement;
    if (
      (element.type !== "node" && element.type !== "way" && element.type !== "relation")
      || typeof element.id !== "number"
      || !Number.isSafeInteger(element.id)
    ) {
      continue;
    }

    const tags = isRecord(element.tags) ? element.tags : {};
    const category = classify(tags);
    if (!category) continue;

    const latitude = typeof element.lat === "number" ? element.lat : element.center?.lat;
    const longitude = typeof element.lon === "number" ? element.lon : element.center?.lon;
    if (
      typeof latitude !== "number"
      || typeof longitude !== "number"
      || !Number.isFinite(latitude)
      || !Number.isFinite(longitude)
      || latitude < -90
      || latitude > 90
      || longitude < -180
      || longitude > 180
    ) {
      continue;
    }

    const key = `${element.type}/${element.id}`;
    const name = isString(tags["name:fr"])
      ? tags["name:fr"].trim()
      : isString(tags.name)
        ? tags.name.trim()
        : isString(tags["name:en"])
          ? tags["name:en"].trim()
          : null;
    const locality = [tags["addr:suburb"], tags["addr:city"], tags["addr:town"], tags["addr:village"]]
      .find(isString);

    places.set(key, {
      id: key,
      osmType: element.type,
      osmId: element.id,
      category,
      name,
      locality: isString(locality) ? locality.trim() : null,
      latitude,
      longitude,
    });
  }

  return [...places.values()].sort((first, second) => {
    if (Boolean(first.name) !== Boolean(second.name)) return first.name ? -1 : 1;
    return (first.name ?? "").localeCompare(second.name ?? "");
  });
}
