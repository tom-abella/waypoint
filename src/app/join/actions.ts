"use server";

import { redirect } from "next/navigation";
import { createClient, hasSupabaseEnv } from "@/lib/supabase/server";

export type JoinState = { error?: string } | null;

export async function redeemInvite(_previous: JoinState, formData: FormData): Promise<JoinState> {
  const code = String(formData.get("code") ?? "")
    .trim()
    .toLowerCase();

  if (!/^[a-z0-9]{16,32}$/.test(code)) {
    return { error: "That invite code doesn't look right. Check the link again." };
  }
  if (!hasSupabaseEnv()) {
    return { error: "Supabase isn't connected yet. Add your keys to .env.local and restart the app." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in first, then open the invite link again." };

  const { error } = await supabase.rpc("redeem_space_invite", { p_code: code });
  if (error) {
    if (/already in another space/i.test(error.message)) {
      return { error: "You're already in a space. Waypoint keeps one shared log per person for now." };
    }
    if (/already full|already has two/i.test(error.message)) {
      return { error: "That space already has its two people." };
    }
    if (/invalid|expired/i.test(error.message)) {
      return { error: "That invite is invalid or has expired. Ask your person for a fresh link." };
    }
    console.error("Redeem invite failed", error.message);
    return { error: "Couldn't join just now. Try again in a moment." };
  }

  redirect("/app");
}
