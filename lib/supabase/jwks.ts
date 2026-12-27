import type { JWK } from "@supabase/supabase-js";

export interface JwksResponse {
  keys: JWK[];
}

const JWKS_TTL_MS = 10 * 60 * 1000;

let cachedOrigin: string | null = null;
let cachedJwks: JwksResponse | null = null;
let cachedAt = 0;
let inFlightOrigin: string | null = null;
let inFlightPromise: Promise<JwksResponse | undefined> | null = null;

export function hasSupabaseAuthCookie(
  cookies: ReadonlyArray<{ name: string; value: string }>
): boolean {
  return cookies.some(
    (c) =>
      c.name.startsWith("sb-") &&
      c.name.includes("-auth-token") &&
      c.value.length > 0
  );
}

export function resetJwksCacheForTests(): void {
  cachedOrigin = null;
  cachedJwks = null;
  cachedAt = 0;
  inFlightOrigin = null;
  inFlightPromise = null;
}

export async function getCachedJwks(
  supabaseUrl: string,
  fetchImpl: typeof fetch = fetch
): Promise<JwksResponse | undefined> {
  const origin = supabaseUrl.replace(/\/+$/, "");
  const now = Date.now();

  if (
    cachedOrigin === origin &&
    cachedJwks !== null &&
    now - cachedAt < JWKS_TTL_MS
  ) {
    return cachedJwks;
  }

  if (inFlightOrigin === origin && inFlightPromise !== null) {
    return inFlightPromise;
  }

  const fetchTask = (async (): Promise<JwksResponse | undefined> => {
    try {
      const response = await fetchImpl(
        `${origin}/auth/v1/.well-known/jwks.json`,
        {
          headers: { Accept: "application/json" },
        }
      );

      if (!response.ok) {
        return cachedOrigin === origin && cachedJwks !== null
          ? cachedJwks
          : undefined;
      }

      const json = (await response.json()) as Partial<JwksResponse> | null;
      if (!json || !Array.isArray(json.keys) || json.keys.length === 0) {
        return undefined;
      }

      const jwks: JwksResponse = { keys: json.keys };
      cachedOrigin = origin;
      cachedJwks = jwks;
      cachedAt = Date.now();
      return jwks;
    } catch {
      return cachedOrigin === origin && cachedJwks !== null
        ? cachedJwks
        : undefined;
    } finally {
      if (inFlightOrigin === origin) {
        inFlightOrigin = null;
        inFlightPromise = null;
      }
    }
  })();

  inFlightOrigin = origin;
  inFlightPromise = fetchTask;
  return fetchTask;
}
