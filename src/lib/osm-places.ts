import { cleanCategory } from "@/lib/space";
import type { PlaceCandidate } from "@/lib/types";

// Server-only place search built on OpenStreetMap data via Photon (komoot).
// Free, no API key. Public Photon asks for fair use: searches happen only on submit,
// never per keystroke, and suggestions make at most three calls at once.

const PHOTON_ENDPOINT = process.env.PHOTON_ENDPOINT?.trim() || "https://photon.komoot.io/api/";
const USER_AGENT = "Waypoint/0.1 (shared place log; OpenStreetMap Photon client)";

export class PlaceSearchError extends Error {}

export type NearInput = {
  lat: number;
  lng: number;
  radius?: number;
  label?: string;
};

type PhotonFeature = {
  geometry?: { coordinates?: unknown };
  properties?: Record<string, unknown>;
};

function text(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function finite(value: unknown): number | null {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function categoryFor(osmKey: string, osmValue: string): string {
  const value = osmValue.toLowerCase();
  if (value && value !== "yes" && value !== "no") return cleanCategory(value) || "Place";
  if (osmKey) return cleanCategory(osmKey) || "Place";
  return "Place";
}

function addressFor(props: Record<string, unknown>): string {
  const street = [text(props.housenumber), text(props.street)].filter(Boolean).join(" ");
  const locality = text(props.city) || text(props.district) || text(props.county) || text(props.state);
  const parts: string[] = [];
  for (const part of [street, locality, text(props.postcode), text(props.country)]) {
    if (part && parts[parts.length - 1] !== part) parts.push(part);
  }
  return parts.join(", ").slice(0, 300);
}

function countryCodeFor(props: Record<string, unknown>): string | null {
  const code = text(props.countrycode).toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : null;
}

function sourceIdFor(osmType: string, osmId: string, lat: number, lng: number): string {
  if (osmType && osmId) return `osm:${osmType.toLowerCase()}/${osmId}`;
  return `osm:${lat.toFixed(5)},${lng.toFixed(5)}`;
}

const POI_KEYS = new Set([
  "amenity",
  "tourism",
  "leisure",
  "shop",
  "historic",
  "natural",
  "office",
  "craft",
  "healthcare",
  "sport",
]);
const LOW_PRIORITY_KEYS = new Set(["highway", "railway", "building", "waterway", "barrier"]);

// Photon happily returns "Museum Street" for "museum". Keep everything, but let
// actual places (cafés, museums, shops) come before roads and buildings.
function featureRank(feature: PhotonFeature): number {
  const key = text(feature.properties?.osm_key).toLowerCase();
  if (POI_KEYS.has(key)) return 0;
  if (LOW_PRIORITY_KEYS.has(key)) return 2;
  return 1;
}

function toCandidate(feature: PhotonFeature): PlaceCandidate | null {
  const coordinates = feature.geometry?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length < 2) return null;

  const lng = finite(coordinates[0]);
  const lat = finite(coordinates[1]);
  if (lat === null || lng === null || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;

  const props = feature.properties ?? {};
  const name = text(props.name);
  if (!name) return null;

  const osmType = text(props.osm_type);
  const osmId = text(props.osm_id);
  const sourceId = sourceIdFor(osmType, osmId, lat, lng);

  return {
    sourceId: sourceId.slice(0, 300),
    name: name.slice(0, 200),
    address: addressFor(props),
    category: categoryFor(text(props.osm_key), text(props.osm_value)),
    countryCode: countryCodeFor(props),
    lat,
    lng,
    mapsUrl: `https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lng.toFixed(5)}#map=17/${lat.toFixed(5)}/${lng.toFixed(5)}`,
  };
}

export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const earthRadius = 6_371_000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.min(1, Math.sqrt(h)));
}

function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Drop repeated OSM objects and node/way duplicates of the same named place. */
function dedupe(places: PlaceCandidate[]): PlaceCandidate[] {
  const kept: PlaceCandidate[] = [];
  const seenIds = new Set<string>();
  for (const place of places) {
    if (seenIds.has(place.sourceId)) continue;
    const name = normaliseName(place.name);
    const duplicate = kept.some(
      (other) =>
        other.lat !== null &&
        other.lng !== null &&
        place.lat !== null &&
        place.lng !== null &&
        normaliseName(other.name) === name &&
        distanceMeters({ lat: other.lat, lng: other.lng }, { lat: place.lat, lng: place.lng }) < 100,
    );
    if (duplicate) continue;
    seenIds.add(place.sourceId);
    kept.push(place);
  }
  return kept;
}

export async function searchPlaces(input: {
  query: string;
  near?: NearInput | null;
  osmTags?: string[];
  maxResults?: number;
}): Promise<PlaceCandidate[]> {
  const query = input.query.trim();
  if (!query) throw new PlaceSearchError("Type what you're looking for first.");

  const maxResults = clamp(Math.trunc(input.maxResults ?? 8), 1, 20);
  const near = input.near ?? null;
  const radius = near ? clamp(near.radius ?? 5000, 100, 50_000) : null;

  const params = new URLSearchParams({
    q: query,
    lang: "en",
    // Photon biases by proximity rather than hard-filtering, so ask for a fuller page
    // when searching near a point and trim to the radius afterwards.
    limit: String(near ? 20 : maxResults),
  });

  if (near) {
    params.set("lat", String(near.lat));
    params.set("lon", String(near.lng));
    params.set("zoom", radius! <= 2000 ? "16" : radius! <= 10_000 ? "15" : "13");
  }
  for (const tag of input.osmTags ?? []) {
    if (/^[a-z_]+:[a-z0-9_]+$/i.test(tag)) params.append("osm_tag", tag);
  }

  let response: Response;
  try {
    response = await fetch(`${PHOTON_ENDPOINT}?${params.toString()}`, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    console.error("OpenStreetMap search request failed", error);
    throw new PlaceSearchError("OpenStreetMap didn't answer. Check your connection and try again.");
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error(`OpenStreetMap search error ${response.status}`, detail.slice(0, 500));
    if (response.status === 429) {
      throw new PlaceSearchError("OpenStreetMap's free search is rate-limiting us right now. Give it a few seconds and try again.");
    }
    throw new PlaceSearchError("OpenStreetMap search didn't answer properly. Try again in a moment.");
  }

  const payload = (await response.json().catch(() => null)) as { features?: PhotonFeature[] } | null;
  if (!payload || !Array.isArray(payload.features)) {
    throw new PlaceSearchError("OpenStreetMap sent back something unreadable. Try again in a moment.");
  }

  const candidates = payload.features
    .map((feature, index) => ({ place: toCandidate(feature), rank: featureRank(feature), index }))
    .filter((entry) => {
      if (!entry.place) return false;
      if (!near || radius === null) return true;
      const { lat, lng } = entry.place;
      return lat !== null && lng !== null && distanceMeters({ lat: near.lat, lng: near.lng }, { lat, lng }) <= radius;
    })
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.place as PlaceCandidate);

  return dedupe(candidates).slice(0, maxResults);
}
