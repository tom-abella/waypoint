/** Supabase URL + browser-safe key (new publishable key, or legacy anon key). */
export function supabaseCredentials(): { url: string | undefined; key: string | undefined } {
  return {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };
}

export function hasSupabaseEnv(): boolean {
  const { url, key } = supabaseCredentials();
  return Boolean(url && key);
}
