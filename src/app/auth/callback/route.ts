import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { safeNext } from "@/lib/redirect";
import { createClient, hasSupabaseEnv } from "@/lib/supabase/server";

const OTP_TYPES: EmailOtpType[] = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];

function backToLogin(origin: string, next: string, message: string) {
  const target = new URL("/login", origin);
  target.searchParams.set("next", next);
  target.searchParams.set("error", message);
  return NextResponse.redirect(target);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const next = safeNext(url.searchParams.get("next"));
  const errorDescription = url.searchParams.get("error_description");

  if (errorDescription) return backToLogin(url.origin, next, errorDescription);
  if (!hasSupabaseEnv()) return backToLogin(url.origin, next, "Supabase isn't connected yet.");

  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
    return backToLogin(url.origin, next, "That confirmation link didn't work. Try signing in instead.");
  }

  if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
    return backToLogin(url.origin, next, "That confirmation link didn't work. Try signing in instead.");
  }

  return backToLogin(url.origin, next, "That link was missing something. Try signing in instead.");
}
