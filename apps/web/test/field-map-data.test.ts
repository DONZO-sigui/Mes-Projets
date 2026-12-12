import { describe, expect, it } from "vitest";
import { parseFieldPlaces } from "../src/lib/field-map-data";

describe("parseFieldPlaces", () => {
  it("reconnaît les hôtels, plages et sites touristiques avec leurs coordonnées", () => {
    const places = parseFieldPlaces({
      elements: [
        { type: "node", id: 1, lat: 9.5, lon: -13.7, tags: { tourism: "hotel", name: "Hôtel test" } },
        { type: "way", id: 2, center: { lat: 10, lon: -14 }, tags: { natural: "beach" } },
        { type: "relation", id: 3, center: { lat: 11, lon: -12 }, tags: { tourism: "attraction", "name:fr": "Site test" } },
      ],
    });

    expect(places).toHaveLength(3);
    expect(places.map((place) => place.category)).toEqual(["hotel", "tourism", "beach"]);
    expect(places[0]).toMatchObject({ name: "Hôtel test", latitude: 9.5, longitude: -13.7 });
    expect(places[1]?.name).toBe("Site test");
  });

  it("ignore les éléments sans géolocalisation ou sans intérêt touristique", () => {
    const places = parseFieldPlaces({
      elements: [
        { type: "node", id: 1, tags: { tourism: "hotel", name: "Coordonnées manquantes" } },
        { type: "node", id: 2, lat: 9.5, lon: -13.7, tags: { amenity: "restaurant" } },
      ],
    });

    expect(places).toEqual([]);
  });

  it("rejette une réponse Overpass invalide", () => {
    expect(() => parseFieldPlaces({ elements: "invalide" })).toThrow("La réponse cartographique est invalide.");
  });
});
