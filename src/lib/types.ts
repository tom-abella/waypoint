import type { Database } from "@/lib/supabase/database.types";

type PublicTables = Database["public"]["Tables"];

export type Place = PublicTables["places"]["Row"];
export type Visit = PublicTables["visits"]["Row"];
export type Tag = PublicTables["tags"]["Row"];
export type VisitTag = PublicTables["visit_tags"]["Row"];
export type VisitRating = PublicTables["visit_ratings"]["Row"];
export type Plan = PublicTables["plans"]["Row"];
export type Member = PublicTables["space_members"]["Row"];

export type PlanStatus = Database["public"]["Enums"]["plan_status"];
export type WouldReturn = Database["public"]["Enums"]["would_return"];

/** Computed on display, never stored. */
export type Verdict = "worth" | "mixed" | "no" | "pending";

export type SpaceData = {
  places: Place[];
  visits: Visit[];
  ratings: VisitRating[];
  tags: Tag[];
  visitTags: VisitTag[];
  plans: Plan[];
  members: Member[];
};

/** A place as the search provider returns it, before it lives in our database. */
export type PlaceCandidate = {
  /** Provider place id. Stored in `places.google_place_id`, unique per space. */
  sourceId: string;
  name: string;
  address: string;
  category: string;
  lat: number | null;
  lng: number | null;
  mapsUrl: string | null;
};

export type Suggestion = PlaceCandidate & {
  reason: string;
  seedName: string;
};

export type SuggestionsResponse = {
  suggestions: Suggestion[];
  seeds: { id: string; name: string }[];
};
