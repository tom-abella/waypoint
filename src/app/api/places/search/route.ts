import { NextResponse } from "next/server";
import { placesErrorResponse } from "@/lib/api-errors";
import { requireSpaceMember } from "@/lib/api";
import { searchPlaces, type NearInput } from "@/lib/osm-places";

type SearchBody = {
  spaceId?: unknown;
  query?: unknown;
  near?: unknown;
  includeLogged?: unknown;
};

function parseNear(value: unknown): NearInput | null | "invalid" {
  if (value === undefined || value === null) return null;
  if (typeof value !== "object") return "invalid";
  const near = value as Record<string, unknown>;
  const lat = near.lat;
  const lng = near.lng;
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) return "invalid";
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return "invalid";
  const radius =
    typeof near.radius === "number" && Number.isFinite(near.radius)
      ? Math.min(Math.max(near.radius, 100), 50_000)
      : 5000;
  const label = typeof near.label === "string" ? near.label.trim().slice(0, 100) : "";
  return { lat, lng, radius, label };
}

export async function POST(request: Request) {
  let body: SearchBody;
  try {
    body = (await request.json()) as SearchBody;
  } catch {
    return NextResponse.json({ error: "That search came through garbled." }, { status: 400 });
  }

  const query = typeof body.query === "string" ? body.query.trim().slice(0, 200) : "";
  const near = parseNear(body.near);
  if (near === "invalid") {
    return NextResponse.json({ error: "That location doesn't look right." }, { status: 400 });
  }
  if (!query) {
    return NextResponse.json(
      { error: near ? "Add a keyword to go with that location." : "Type something to search for first." },
      { status: 400 },
    );
  }

  const context = await requireSpaceMember(body.spaceId);
  if (!context.ok) return context.response;

  // Suggestion searches skip anything already in the log. The log-a-stop flow passes
  // includeLogged so a revisit can find an existing place.
  const excluded = new Set<string>();
  if (body.includeLogged !== true) {
    const { data, error } = await context.supabase
      .from("places")
      .select("google_place_id")
      .eq("space_id", context.spaceId);
    if (error) {
      console.error("Could not load logged places", error.message);
      return NextResponse.json({ error: "Couldn't check your log before searching. Try again." }, { status: 500 });
    }
    for (const place of data ?? []) excluded.add(place.google_place_id);
  }

  try {
    const results = await searchPlaces({ query, near, maxResults: 10 });
    return NextResponse.json({ results: results.filter((place) => !excluded.has(place.sourceId)) });
  } catch (error) {
    return placesErrorResponse(error);
  }
}
