import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient, hasSupabaseEnv } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import type { SpaceKind } from "@/lib/types";

type MemberContext =
  | {
      ok: true;
      supabase: SupabaseClient<Database>;
      userId: string;
      spaceId: string;
      spaceKind: SpaceKind;
    }
  | { ok: false; response: NextResponse };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** API routes only work for a signed-in member of the requested space. RLS still scopes every query. */
export async function requireSpaceMember(requestedSpaceId: unknown): Promise<MemberContext> {
  if (typeof requestedSpaceId !== "string" || !UUID_PATTERN.test(requestedSpaceId.trim())) {
    return { ok: false, response: NextResponse.json({ error: "Pick a space first." }, { status: 400 }) };
  }
  const spaceId = requestedSpaceId.trim();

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
    .eq("space_id", spaceId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    console.error("Membership lookup failed", error.message);
    return { ok: false, response: NextResponse.json({ error: "Couldn't check your space. Try again." }, { status: 500 }) };
  }
  if (!membership) {
    return { ok: false, response: NextResponse.json({ error: "You're not in that space." }, { status: 403 }) };
  }

  const { data: space, error: spaceError } = await supabase
    .from("spaces")
    .select("kind")
    .eq("id", spaceId)
    .maybeSingle();
  if (spaceError || !space) {
    return { ok: false, response: NextResponse.json({ error: "Couldn't open that space. Try again." }, { status: 404 }) };
  }

  return { ok: true, supabase, userId: user.id, spaceId, spaceKind: space.kind };
}
