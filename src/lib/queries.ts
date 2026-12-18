"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import type { SpaceData } from "@/lib/types";

export const spaceQueryKey = (spaceId: string) => ["space", spaceId] as const;

export async function fetchSpaceData(spaceId: string): Promise<SpaceData> {
  const supabase = createClient();
  const [places, visits, ratings, tags, visitTags, plans, members] = await Promise.all([
    supabase.from("places").select("*").eq("space_id", spaceId).order("name"),
    supabase
      .from("visits")
      .select("*")
      .eq("space_id", spaceId)
      .order("visited_on", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("visit_ratings").select("*").eq("space_id", spaceId),
    supabase.from("tags").select("*").eq("space_id", spaceId).order("name"),
    supabase.from("visit_tags").select("*").eq("space_id", spaceId),
    supabase.from("plans").select("*").eq("space_id", spaceId).order("created_at", { ascending: false }),
    supabase.from("space_members").select("*").eq("space_id", spaceId).order("joined_at"),
  ]);

  const failed = [places, visits, ratings, tags, visitTags, plans, members].find((result) => result.error);
  if (failed?.error) throw new Error(failed.error.message);

  return {
    places: places.data ?? [],
    visits: visits.data ?? [],
    ratings: ratings.data ?? [],
    tags: tags.data ?? [],
    visitTags: visitTags.data ?? [],
    plans: plans.data ?? [],
    members: members.data ?? [],
  };
}

export function useSpaceData(spaceId: string) {
  return useQuery({
    queryKey: spaceQueryKey(spaceId),
    queryFn: () => fetchSpaceData(spaceId),
  });
}

export function useInvalidateSpace(spaceId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: spaceQueryKey(spaceId) });
}

const REALTIME_TABLES = [
  "space_members",
  "places",
  "visits",
  "tags",
  "visit_tags",
  "visit_ratings",
  "plans",
] as const;

/** Refresh the space whenever the other person changes something. RLS still filters every event. */
export function useSpaceRealtime(spaceId: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: spaceQueryKey(spaceId) });
      }, 150);
    };

    const channel = supabase.channel(`space:${spaceId}`);
    for (const table of REALTIME_TABLES) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `space_id=eq.${spaceId}` },
        refresh,
      );
    }
    channel.subscribe();

    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [queryClient, spaceId]);
}
