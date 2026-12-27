import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getCachedJwks, hasSupabaseAuthCookie } from "./jwks";

type CookieToSet = {
  name: string;
  value: string;
  options: CookieOptions;
};

const NON_LOGIN_PUBLIC_PREFIXES = [
  "/drop",
  "/api/drop",
  "/api/cron",
  "/manifest.webmanifest",
  "/sw.js",
  "/icons",
  "/auth",
];

function isNonLoginPublicPath(pathname: string): boolean {
  return NON_LOGIN_PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export async function updateSession(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/api/") || isNonLoginPublicPath(pathname)) {
    return NextResponse.next({ request });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Redirect unconfigured deployments cleanly to /login instead of crashing protected routes
  if (!url || !anonKey) {
    if (pathname !== "/login") {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/login";
      return NextResponse.redirect(redirectUrl);
    }
    return NextResponse.next({ request });
  }

  if (!hasSupabaseAuthCookie(request.cookies.getAll())) {
    if (pathname === "/login") {
      return NextResponse.next({ request });
    }
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    return NextResponse.redirect(redirectUrl);
  }

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: CookieToSet[], headers?: Record<string, string>) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
        if (headers) {
          Object.entries(headers).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value)
          );
        }
      },
    },
  });

  const jwks = await getCachedJwks(url);
  const { data, error } = await supabase.auth.getClaims(
    undefined,
    jwks ? { jwks } : undefined
  );

  const isAuthenticated = !error && Boolean(data?.claims?.sub);

  if (!isAuthenticated && pathname !== "/login") {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    return NextResponse.redirect(redirectUrl);
  }

  if (isAuthenticated && pathname === "/login") {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/";
    return NextResponse.redirect(redirectUrl);
  }

  return supabaseResponse;
}
