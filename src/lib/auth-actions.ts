"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeNext } from "@/lib/redirect";
import { createClient, hasSupabaseEnv } from "@/lib/supabase/server";

export type AuthState = { error?: string; message?: string } | null;

const NOT_CONFIGURED = "Supabase isn't connected yet. Add your keys to .env.local and restart the app.";

async function siteOrigin(): Promise<string> {
  const list = await headers();
  const origin = list.get("origin");
  if (origin) return origin;
  const host = list.get("x-forwarded-host") ?? list.get("host");
  const proto = list.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  return host ? `${proto}://${host}` : "http://localhost:3000";
}

export async function signIn(_previous: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = safeNext(String(formData.get("next") ?? ""));

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "That email doesn't look right." };
  if (!password) return { error: "Enter your password." };
  if (!hasSupabaseEnv()) return { error: NOT_CONFIGURED };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    if (/email not confirmed/i.test(error.message)) {
      return { error: "Confirm your email first — the link is waiting in your inbox." };
    }
    if (/invalid api key|fetch failed|failed to fetch/i.test(error.message)) {
      return { error: "Couldn't reach Supabase. Check your project keys and connection." };
    }
    return { error: "That email and password don't match. Try again." };
  }

  redirect(next);
}

export async function signUp(_previous: AuthState, formData: FormData): Promise<AuthState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = safeNext(String(formData.get("next") ?? ""));

  if (name.length < 1 || name.length > 40) return { error: "Add your name (up to 40 characters)." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "That email doesn't look right." };
  if (password.length < 8) return { error: "Use at least 8 characters for your password." };
  if (!hasSupabaseEnv()) return { error: NOT_CONFIGURED };

  const origin = await siteOrigin();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: name },
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });

  if (error) {
    if (/already registered|already exists/i.test(error.message)) {
      return { error: "That email already has an account. Try signing in." };
    }
    if (/password/i.test(error.message)) return { error: "That password was refused. Try a longer one." };
    if (/rate limit|too many/i.test(error.message)) return { error: "Too many attempts. Give it a minute and try again." };
    return { error: error.message };
  }

  if (data.session) redirect(next);

  if (data.user && data.user.identities && data.user.identities.length === 0) {
    return { error: "That email already has an account. Try signing in instead." };
  }

  return {
    message: "Almost in. Check your inbox for a confirmation link, then come back and sign in.",
  };
}

export async function signOut() {
  if (hasSupabaseEnv()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/");
}
