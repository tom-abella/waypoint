import { NextResponse } from "next/server";
import { requireSpaceMember } from "@/lib/api";
import { searchPlaces } from "@/lib/osm-places";
import { chooseSeeds, seedReason, seedSearch } from "@/lib/space";
import type { Suggestion } from "@/lib/types";

export async function POST(request: Request) {
  let body: { spaceId?: unknown };
  try {
    body = (await request.json()) as { spaceId?: unknown };
  } catch {
    return NextResponse.json({ error: "That request came through garbled." }, { status: 400 });
  }

  const context = await requireSpaceMember(body.spaceId);
  if (!context.ok) return context.response;

  const { supabase, spaceId, spaceKind } = context;
  const [placesResult, visitsResult, ratingsResult, tagsResult, visitTagsResult, membersResult] = await Promise.all([
    supabase.from("places").select("*").eq("space_id", spaceId),
    supabase.from("visits").select("*").eq("space_id", spaceId),
    supabase.from("visit_ratings").select("*").eq("space_id", spaceId),
    supabase.from("tags").select("*").eq("space_id", spaceId),
    supabase.from("visit_tags").select("*").eq("space_id", spaceId),
    supabase.from("space_members").select("*").eq("space_id", spaceId),
  ]);

  const failed = [placesResult, visitsResult, ratingsResult, tagsResult, visitTagsResult, membersResult].find(
    (result) => result.error,
  );
  if (failed?.error) {
    console.error("Could not load space for suggestions", failed.error.message);
    return NextResponse.json({ error: "Couldn't read your log just now. Try again." }, { status: 500 });
  }

  const places = placesResult.data ?? [];
  const seeds = chooseSeeds(
    {
      places,
      visits: visitsResult.data ?? [],
      ratings: ratingsResult.data ?? [],
      tags: tagsResult.data ?? [],
      visitTags: visitTagsResult.data ?? [],
      members: membersResult.data ?? [],
    },
    3,
    spaceKind,
  );

  if (seeds.length === 0) {
    return NextResponse.json({ suggestions: [], seeds: [] });
  }

  const loggedIds = new Set(places.map((place) => place.google_place_id));
  const grouped = await Promise.allSettled(
    seeds.map(async (seed) => {
      const spec = seedSearch(seed);
      if (!spec) return [] as Suggestion[];
      const hasLocation = seed.place.lat !== null && seed.place.lng !== null;
      const results = await searchPlaces({
        query: spec.query,
        osmTags: spec.osmTags,
        near: hasLocation ? { lat: seed.place.lat!, lng: seed.place.lng!, radius: 5000 } : null,
        maxResults: 8,
      });
      return results.map((place) => ({
        ...place,
        reason: seedReason(seed, spaceKind),
        seedName: seed.place.name,
      }));
    }),
  );

  const fulfilled = grouped.filter(
    (result): result is PromiseFulfilledResult<Suggestion[]> => result.status === "fulfilled",
  );
  if (fulfilled.length === 0) {
    const firstReason = grouped.find((result) => result.status === "rejected")?.reason;
    console.error("Suggestion search failed", firstReason);
    return NextResponse.json(
      {
        error:
          firstReason instanceof Error
            ? firstReason.message
            : "OpenStreetMap didn't answer. Try again in a moment.",
      },
      { status: 502 },
    );
  }

  const seen = new Set<string>(loggedIds);
  const suggestions: Suggestion[] = [];
  for (const result of fulfilled) {
    for (const suggestion of result.value) {
      if (seen.has(suggestion.sourceId)) continue;
      seen.add(suggestion.sourceId);
      suggestions.push(suggestion);
      if (suggestions.length >= 12) break;
    }
    if (suggestions.length >= 12) break;
  }

  return NextResponse.json({
    suggestions,
    seeds: seeds.map((seed) => ({ id: seed.place.id, name: seed.place.name })),
  });
}
