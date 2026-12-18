import { createClient } from "@/lib/supabase/client";
import { cleanHikeDetails, isValidVisitDate, normalizeTag } from "@/lib/space";
import type {
  HikeDetails,
  PlaceCandidate,
  Place,
  Plan,
  PlanStatus,
  VisitRating,
  WouldReturn,
} from "@/lib/types";

// Browser-side mutations. Every one of these still goes through RLS; the rules
// about who can read or edit what live in Postgres, not here.

function raise(message: string): never {
  throw new Error(message);
}

export async function ensurePlace(spaceId: string, candidate: PlaceCandidate): Promise<Place> {
  const supabase = createClient();
  const findExisting = async () => {
    const { data, error } = await supabase
      .from("places")
      .select("*")
      .eq("space_id", spaceId)
      .eq("google_place_id", candidate.sourceId)
      .maybeSingle();
    if (error) raise("Couldn't check your log for that place. Try again.");
    return data;
  };

  const existing = await findExisting();
  const nextCategory = candidate.category.trim();
  const nextCountryCode = candidate.countryCode?.trim().toUpperCase() || null;
  if (nextCountryCode && !/^[A-Z]{2}$/.test(nextCountryCode)) raise("Pick a valid country for that place.");
  if (existing) {
    const categoryChanged = Boolean(nextCategory) && nextCategory !== existing.category;
    const countryChanged = Boolean(nextCountryCode) && nextCountryCode !== existing.country_code;
    if (categoryChanged || countryChanged) {
      const { data: updated } = await supabase
        .from("places")
        .update({
          category: nextCategory || existing.category,
          country_code: nextCountryCode ?? existing.country_code,
        })
        .eq("id", existing.id)
        .eq("space_id", spaceId)
        .select("*")
        .single();
      if (updated) return updated;
    }
    return existing;
  }

  const countryCode = nextCountryCode;
  const { data, error } = await supabase
    .from("places")
    .insert({
      space_id: spaceId,
      // Column name is kept from the original schema; it now holds the OpenStreetMap id.
      google_place_id: candidate.sourceId.slice(0, 300),
      name: candidate.name.trim().slice(0, 200),
      address: candidate.address.trim(),
      category: candidate.category.trim(),
      country_code: countryCode,
      lat: candidate.lat,
      lng: candidate.lng,
      google_maps_url: candidate.mapsUrl,
    })
    .select("*")
    .single();

  if (error) {
    // Someone else added the same place a second earlier.
    if (error.code === "23505") {
      const raced = await findExisting();
      if (raced) return raced;
    }
    raise("Couldn't save that place. Check your connection and try again.");
  }
  return data!;
}

export async function logVisit(input: {
  spaceId: string;
  candidate: PlaceCandidate;
  visitedOn: string;
  hikeDetails?: HikeDetails | null;
}): Promise<string> {
  if (!isValidVisitDate(input.visitedOn)) raise("Pick a valid date that isn't in the future.");
  const place = await ensurePlace(input.spaceId, input.candidate);
  const supabase = createClient();
  const hikeDetails = cleanHikeDetails(input.hikeDetails);
  const { data, error } = await supabase
    .from("visits")
    .insert({
      space_id: input.spaceId,
      place_id: place.id,
      visited_on: input.visitedOn,
      hike_details: hikeDetails ?? null,
    })
    .select("id")
    .single();
  if (error || !data) raise("Couldn't add that stop. Check your connection and try again.");
  return data!.id;
}

export async function saveRating(input: {
  visitId: string;
  spaceId: string;
  userId: string;
  rating: number;
  note: string;
  wouldReturn: WouldReturn | null;
}): Promise<VisitRating> {
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) raise("Pick a rating from 1 to 5.");
  const note = input.note.trim().slice(0, 1000) || null;
  const wouldReturn = input.wouldReturn;
  const supabase = createClient();

  const { data: existing, error: findError } = await supabase
    .from("visit_ratings")
    .select("visit_id")
    .eq("visit_id", input.visitId)
    .eq("user_id", input.userId)
    .maybeSingle();
  if (findError) raise("Couldn't load your rating. Try again.");

  if (existing) {
    const { data, error } = await supabase
      .from("visit_ratings")
      .update({ rating: input.rating, note, would_return: wouldReturn })
      .eq("visit_id", input.visitId)
      .eq("user_id", input.userId)
      .select("*")
      .single();
    if (error || !data) raise("Couldn't update your take. Check your connection and try again.");
    return data!;
  }

  const { data, error } = await supabase
    .from("visit_ratings")
    .insert({
      visit_id: input.visitId,
      space_id: input.spaceId,
      rating: input.rating,
      note,
      would_return: wouldReturn,
    })
    .select("*")
    .single();
  if (error || !data) raise("Couldn't save your take. Check your connection and try again.");
  return data!;
}

export async function addTagToVisit(input: { visitId: string; spaceId: string; rawName: string }) {
  const name = normalizeTag(input.rawName);
  if (!name) raise("Type a word or two for the tag.");
  const supabase = createClient();

  const findTag = async () => {
    const { data, error } = await supabase
      .from("tags")
      .select("*")
      .eq("space_id", input.spaceId)
      .eq("name", name)
      .maybeSingle();
    if (error) raise("Couldn't look up that tag. Try again.");
    return data;
  };

  let tag = await findTag();
  if (!tag) {
    const { data, error } = await supabase
      .from("tags")
      .insert({ space_id: input.spaceId, name })
      .select("*")
      .single();
    if (error) {
      if (error.code === "23505") {
        tag = await findTag();
        if (tag) return attachTag(input.visitId, input.spaceId, tag.id);
      }
      raise("Couldn't create that tag. Try a shorter one.");
    }
    tag = data;
  }
  if (!tag) raise("Couldn't create that tag. Try a shorter one.");
  return attachTag(input.visitId, input.spaceId, tag.id);
}

async function attachTag(visitId: string, spaceId: string, tagId: string) {
  const supabase = createClient();
  const { error } = await supabase.from("visit_tags").insert({ visit_id: visitId, tag_id: tagId, space_id: spaceId });
  // 23505 means it's already on this stop, which is fine.
  if (error && error.code !== "23505") raise("Couldn't add that tag. Try again.");
}

export async function removeTagFromVisit(input: { visitId: string; tagId: string }) {
  const supabase = createClient();
  const { error } = await supabase
    .from("visit_tags")
    .delete()
    .eq("visit_id", input.visitId)
    .eq("tag_id", input.tagId);
  if (error) raise("Couldn't remove that tag. Try again.");
}

export async function addPlan(input: {
  spaceId: string;
  candidate: PlaceCandidate;
  note?: string;
}): Promise<{ plan: Plan; created: boolean }> {
  const place = await ensurePlace(input.spaceId, input.candidate);
  const supabase = createClient();
  const findOpen = async () => {
    const { data, error } = await supabase
      .from("plans")
      .select("*")
      .eq("space_id", input.spaceId)
      .eq("place_id", place.id)
      .in("status", ["idea", "planned"])
      .maybeSingle();
    if (error) raise("Couldn't check Up next. Try again.");
    return data;
  };

  const existing = await findOpen();
  if (existing) return { plan: existing, created: false };

  const note = input.note?.trim().slice(0, 500) || null;
  const { data, error } = await supabase
    .from("plans")
    .insert({ space_id: input.spaceId, place_id: place.id, status: "idea", note })
    .select("*")
    .single();
  if (error) {
    if (error.code === "23505") {
      const raced = await findOpen();
      if (raced) return { plan: raced, created: false };
    }
    raise("Couldn't add that to Up next. Check your connection and try again.");
  }
  return { plan: data!, created: true };
}

export async function setPlanStatus(planId: string, status: PlanStatus): Promise<Plan> {
  if (status === "done") raise("Stops are crossed off by logging a visit.");
  const supabase = createClient();
  const { data, error } = await supabase.from("plans").update({ status }).eq("id", planId).select("*").single();
  if (error || !data) raise("Couldn't update that plan. Try again.");
  return data!;
}

export async function removePlan(planId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from("plans").delete().eq("id", planId);
  if (error) raise("Couldn't remove that plan. Try again.");
}

export async function setHidePartnerSetting(spaceId: string, userId: string, hide: boolean): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("space_members")
    .update({ hide_partner_until_rated: hide })
    .eq("space_id", spaceId)
    .eq("user_id", userId)
    .select("user_id")
    .single();
  if (error || !data) raise("Couldn't save that setting. Try again.");
}

export async function updateDisplayName(spaceId: string, userId: string, displayName: string): Promise<void> {
  const name = displayName.trim().slice(0, 40);
  if (!name) raise("Add a name your person would recognise.");
  const supabase = createClient();
  const { data, error } = await supabase
    .from("space_members")
    .update({ display_name: name })
    .eq("space_id", spaceId)
    .eq("user_id", userId)
    .select("user_id")
    .single();
  if (error || !data) raise("Couldn't save your name. Try again.");
}

export async function createInvite(spaceId: string): Promise<string> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("create_space_invite", { p_space_id: spaceId });
  if (error || !data) raise(error?.message || "Couldn't make an invite link. Try again.");
  return data!;
}

export async function createSpace(name: string, displayName: string): Promise<string> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("create_space", {
    p_name: name,
    p_display_name: displayName,
  });
  if (error || !data) {
    throw new Error(error?.message || "Couldn't create your space. Try again.");
  }
  return data!;
}
