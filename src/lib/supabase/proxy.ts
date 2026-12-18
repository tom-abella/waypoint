import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";
import { supabaseCredentials } from "./env";

/** Refresh the auth cookie and do optimistic redirects. Real checks happen in the layout and RLS. */
export async function updateSession(request: NextRequest) {
  const { url, key } = supabaseCredentials();
  if (!url || !key) return NextResponse.next({ request });

  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // getUser() verifies the token with Supabase, unlike getSession() which trusts the cookie.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;

  const redirectTo = (target: string) => {
    const redirect = NextResponse.redirect(new URL(target, request.url));
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  };

  if (!user && pathname.startsWith("/app")) {
    const next = `${pathname}${request.nextUrl.search}`;
    return redirectTo(`/login?next=${encodeURIComponent(next)}`);
  }

  if (user && (pathname === "/" || pathname === "/login" || pathname === "/signup")) {
    return redirectTo("/app");
  }

  return response;
}
