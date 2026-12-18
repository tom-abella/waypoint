import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient, hasSupabaseEnv } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

type MemberContext =
  | { ok: true; supabase: SupabaseClient<Database>; userId: string; spaceId: string }
  | { ok: false; response: NextResponse };

/** API routes only work for a signed-in member of a space. RLS still scopes every query. */
export async function requireSpaceMember(): Promise<MemberContext> {
  if (!hasSupabaseEnv()) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Supabase isn't configured on the server yet." }, { status: 503 }),
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, response: NextResponse.json({ error: "Sign in to keep going." }, { status: 401 }) };
  }

  const { data: membership, error } = await supabase
    .from("space_members")
    .select("space_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    console.error("Membership lookup failed", error.message);
    return { ok: false, response: NextResponse.json({ error: "Couldn't check your space. Try again." }, { status: 500 }) };
  }
  if (!membership) {
    return { ok: false, response: NextResponse.json({ error: "Create or join a space first." }, { status: 403 }) };
  }

  return { ok: true, supabase, userId: user.id, spaceId: membership.space_id };
}
