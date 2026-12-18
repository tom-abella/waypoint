"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import type { SpaceData, SpaceKind } from "@/lib/types";

export const spaceQueryKey = (spaceId: string) => ["space", spaceId] as const;
export const statsQueryKey = (spaceId: string, includeShared = false) =>
  ["space-stats", spaceId, includeShared] as const;

export type SpaceStatsView =
  | { kind: "personal"; countries: number; mountains: number; hikes: number }
  | { kind: "shared"; stops: number; places: number; countries: number; worthReturning: number; upNext: number };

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

export function useSpaceStats(spaceId: string, spaceKind: SpaceKind, includeShared = false) {
  return useQuery({
    queryKey: statsQueryKey(spaceId, spaceKind === "personal" ? includeShared : false),
    queryFn: async (): Promise<SpaceStatsView> => {
      const supabase = createClient();
      if (spaceKind === "personal") {
        const { data, error } = await supabase.rpc("my_stats", { p_include_shared: includeShared });
        if (error) throw new Error("Couldn't count your stats just now.");
        const raw = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
        return {
          kind: "personal",
          countries: Number(raw.countries ?? 0),
          mountains: Number(raw.mountains ?? 0),
          hikes: Number(raw.hikes ?? 0),
        };
      }
      const { data, error } = await supabase.from("space_stats").select("*").eq("space_id", spaceId).maybeSingle();
      if (error) throw new Error("Couldn't count this space's stats just now.");
      return {
        kind: "shared",
        stops: data?.stops ?? 0,
        places: data?.places ?? 0,
        countries: data?.countries ?? 0,
        worthReturning: data?.worth_returning ?? 0,
        upNext: data?.up_next ?? 0,
      };
    },
  });
}

export function useInvalidateSpace(spaceId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: spaceQueryKey(spaceId) }),
      queryClient.invalidateQueries({ queryKey: ["space-stats", spaceId] }),
      queryClient.invalidateQueries({ queryKey: ["similar-suggestions", spaceId] }),
    ]).then(() => undefined);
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
        void queryClient.invalidateQueries({ queryKey: ["space-stats", spaceId] });
        void queryClient.invalidateQueries({ queryKey: ["similar-suggestions", spaceId] });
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
