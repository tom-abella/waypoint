import type { Member, Place, PlaceCandidate, SpaceData, Verdict, VisitRating } from "@/lib/types";

// Kept free of React and Supabase imports so it can be unit tested and reused in route handlers.

export function verdictFor(ratings: VisitRating[], memberIds: string[]): Verdict {
  if (memberIds.length < 2) return "pending";
  const rows = memberIds.map((id) => ratings.find((r) => r.user_id === id));
  if (rows.some((row) => !row)) return "pending";
  const answers = rows.map((row) => row!.would_return);
  if (answers.every((answer) => answer === "yes")) return "worth";
  if (answers.every((answer) => answer === "no")) return "no";
  return "mixed";
}

export const verdictCopy: Record<Verdict, { label: string | null; line: string }> = {
  worth: {
    label: "Worth returning to",
    line: "You both said yes. It's worth going back.",
  },
  mixed: {
    label: "Mixed",
    line: "You didn't land on the same answer. Still in the log.",
  },
  no: {
    label: "Not for us",
    line: "Neither of you would go back. Kept in the log, left out of suggestions.",
  },
  pending: {
    label: null,
    line: "Once you've both rated this stop, the verdict lands here.",
  },
};

export const wouldReturnLabel: Record<VisitRating["would_return"], string> = {
  yes: "Yes, I'd go back",
  maybe: "Maybe",
  no: "No",
};

export const wouldReturnShort: Record<VisitRating["would_return"], string> = {
  yes: "Yes",
  maybe: "Maybe",
  no: "No",
};

export function memberFor(members: Member[], userId: string | null | undefined): Member | undefined {
  return members.find((member) => member.user_id === userId);
}

export function memberName(members: Member[], userId: string | null | undefined): string {
  return memberFor(members, userId)?.display_name ?? "Someone";
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return parts
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

/** Lowercase, collapse spaces and drop a leading '#'. Returns null if nothing is left. */
export function normalizeTag(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^#+/, "")
    .replace(/\s+/g, " ")
    .slice(0, 24)
    .trim();
  return cleaned.length > 0 ? cleaned : null;
}

export function todayISO(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isValidVisitDate(value: string, today = todayISO()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year!, month! - 1, day!));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month! - 1 || date.getUTCDate() !== day) {
    return false;
  }
  return value >= "2000-01-01" && value <= today;
}

function parseDay(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year!, month! - 1, day!);
}

export function formatDay(value: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(parseDay(value));
}

export function formatMonth(value: string): string {
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(parseDay(value));
}

export function formatShortDay(value: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(parseDay(value));
}

/** Turn an OSM slug like "swimming_pool" into a readable label ("Swimming Pool"). */
export function cleanCategory(category: string): string {
  const trimmed = category.trim();
  if (!trimmed) return "";
  return trimmed
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export type PlaceSeed = {
  place: Place;
  tags: string[];
  qualifyingVisits: number;
  latestVisit: string;
};

/**
 * Seeds are places both people liked: both rated a stop 4+ or both said they'd
 * go back, and it wasn't a "both no". Only two-person spaces can produce seeds.
 * The caller's RLS-scoped ratings are used, so hidden ratings never leak in here.
 */
export function chooseSeeds(
  data: Pick<SpaceData, "places" | "visits" | "ratings" | "tags" | "visitTags" | "members">,
  limit = 3,
): PlaceSeed[] {
  const memberIds = data.members.map((member) => member.user_id);
  if (memberIds.length < 2) return [];

  const tagName = new Map(data.tags.map((tag) => [tag.id, tag.name]));
  const tagsByVisit = new Map<string, string[]>();
  for (const link of data.visitTags) {
    const name = tagName.get(link.tag_id);
    if (!name) continue;
    tagsByVisit.set(link.visit_id, [...(tagsByVisit.get(link.visit_id) ?? []), name]);
  }

  const ratingsByVisit = new Map<string, VisitRating[]>();
  for (const rating of data.ratings) {
    ratingsByVisit.set(rating.visit_id, [...(ratingsByVisit.get(rating.visit_id) ?? []), rating]);
  }

  const placeById = new Map(data.places.map((place) => [place.id, place]));
  const candidates = new Map<
    string,
    { place: Place; tagCounts: Map<string, number>; qualifyingVisits: number; latestVisit: string }
  >();

  for (const visit of data.visits) {
    const place = placeById.get(visit.place_id);
    if (!place) continue;
    const visitRatings = ratingsByVisit.get(visit.id) ?? [];
    const rows = memberIds.map((id) => visitRatings.find((rating) => rating.user_id === id));
    if (rows.some((row) => !row)) continue;
    const bothNo = rows.every((row) => row!.would_return === "no");
    const bothHigh = rows.every((row) => row!.rating >= 4);
    const bothYes = rows.every((row) => row!.would_return === "yes");
    if (bothNo || (!bothHigh && !bothYes)) continue;

    const existing = candidates.get(place.id) ?? {
      place,
      tagCounts: new Map<string, number>(),
      qualifyingVisits: 0,
      latestVisit: visit.visited_on,
    };
    existing.qualifyingVisits += 1;
    if (visit.visited_on > existing.latestVisit) existing.latestVisit = visit.visited_on;
    for (const tag of tagsByVisit.get(visit.id) ?? []) {
      existing.tagCounts.set(tag, (existing.tagCounts.get(tag) ?? 0) + 1);
    }
    candidates.set(place.id, existing);
  }

  return [...candidates.values()]
    .sort((a, b) => b.qualifyingVisits - a.qualifyingVisits || b.latestVisit.localeCompare(a.latestVisit))
    .slice(0, limit)
    .map((candidate) => ({
      place: candidate.place,
      tags: [...candidate.tagCounts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 2)
        .map(([tag]) => tag),
      qualifyingVisits: candidate.qualifyingVisits,
      latestVisit: candidate.latestVisit,
    }));
}

export type SeedSearch = { query: string; osmTags?: string[] };

const GENERIC_CATEGORY = /^(place|establishment|point of interest|yes|no)$/i;

// OpenStreetMap/Photon is keyword + tag based, so subjective tags ("quiet", "cheap")
// can't drive suggestions. Known categories become a clean keyword plus an OSM tag
// filter; tags are only the fallback when a place has no useful category.
const CATEGORY_SEARCH: Record<string, SeedSearch> = {
  cafe: { query: "cafe", osmTags: ["amenity:cafe"] },
  "coffee shop": { query: "coffee shop", osmTags: ["amenity:cafe"] },
  restaurant: { query: "restaurant", osmTags: ["amenity:restaurant"] },
  "fast food": { query: "fast food", osmTags: ["amenity:fast_food"] },
  bar: { query: "bar", osmTags: ["amenity:bar", "amenity:pub"] },
  pub: { query: "pub", osmTags: ["amenity:pub"] },
  bakery: { query: "bakery", osmTags: ["shop:bakery"] },
  "swimming pool": { query: "swimming pool", osmTags: ["leisure:swimming_pool", "leisure:sports_centre"] },
  museum: { query: "museum", osmTags: ["tourism:museum"] },
  park: { query: "park", osmTags: ["leisure:park"] },
  gym: { query: "gym", osmTags: ["leisure:fitness_centre"] },
  "fitness centre": { query: "gym", osmTags: ["leisure:fitness_centre"] },
  bookshop: { query: "bookshop", osmTags: ["shop:books"] },
  books: { query: "bookshop", osmTags: ["shop:books"] },
  supermarket: { query: "supermarket", osmTags: ["shop:supermarket"] },
  hotel: { query: "hotel", osmTags: ["tourism:hotel"] },
  viewpoint: { query: "viewpoint", osmTags: ["tourism:viewpoint"] },
  attraction: { query: "attraction", osmTags: ["tourism:attraction"] },
  theatre: { query: "theatre", osmTags: ["amenity:theatre"] },
  cinema: { query: "cinema", osmTags: ["amenity:cinema"] },
  library: { query: "library", osmTags: ["amenity:library"] },
  marketplace: { query: "market", osmTags: ["amenity:marketplace"] },
  "ice cream": { query: "ice cream", osmTags: ["amenity:ice_cream"] },
  garden: { query: "garden", osmTags: ["leisure:garden"] },
};

/** What to search for to find places like this seed, or null if there's nothing useful to go on. */
export function seedSearch(seed: Pick<PlaceSeed, "place" | "tags">): SeedSearch | null {
  const category = seed.place.category.trim();
  if (category && !GENERIC_CATEGORY.test(category)) {
    return CATEGORY_SEARCH[category.toLowerCase()] ?? { query: category.toLowerCase() };
  }
  const tag = seed.tags[0];
  return tag ? { query: tag } : null;
}

export function seedReason(seed: Pick<PlaceSeed, "place" | "tags">): string {
  const tail = seed.tags.length > 0 ? ` · ${seed.tags.join(", ")}` : "";
  return `Because you both liked ${seed.place.name}${tail}`;
}

/** Group visits by month label, preserving the order they are given in. */
export function groupVisitsByMonth<T extends { visited_on: string }>(items: T[]): { month: string; items: T[] }[] {
  const groups: { month: string; items: T[] }[] = [];
  for (const item of items) {
    const month = formatMonth(item.visited_on);
    const last = groups[groups.length - 1];
    if (last && last.month === month) last.items.push(item);
    else groups.push({ month, items: [item] });
  }
  return groups;
}

export function errorText(error: unknown, fallback = "Something went wrong. Give it another go."): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/** A logged place in the same shape as a search result. */
export function placeToCandidate(place: Place): PlaceCandidate {
  return {
    sourceId: place.google_place_id,
    name: place.name,
    address: place.address,
    category: place.category,
    lat: place.lat,
    lng: place.lng,
    mapsUrl: place.google_maps_url,
  };
}
