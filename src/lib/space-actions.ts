"use server";

import { cookies } from "next/headers";
import { createClient, hasSupabaseEnv } from "@/lib/supabase/server";

const SPACE_COOKIE = "wp_space";

export async function selectSpace(spaceId: string): Promise<void> {
  if (!hasSupabaseEnv()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: membership } = await supabase
    .from("space_members")
    .select("space_id")
    .eq("space_id", spaceId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!membership) return;

  const store = await cookies();
  store.set(SPACE_COOKIE, membership.space_id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
