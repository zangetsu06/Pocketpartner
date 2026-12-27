import test from "node:test";
import assert from "node:assert/strict";
import {
  getCachedJwks,
  hasSupabaseAuthCookie,
  resetJwksCacheForTests,
} from "../lib/supabase/jwks.ts";

const SAMPLE_KEY = {
  kty: "EC",
  crv: "P-256",
  alg: "ES256",
  kid: "kid-1",
  key_ops: ["verify"],
  x: "abc",
  y: "def",
};

test("hasSupabaseAuthCookie detects standard and chunked non-empty auth cookies", () => {
  assert.equal(
    hasSupabaseAuthCookie([
      { name: "sb-tzlthpcuvohwdbljlody-auth-token", value: "token-value" },
    ]),
    true
  );
  assert.equal(
    hasSupabaseAuthCookie([
      { name: "sb-tzlthpcuvohwdbljlody-auth-token.0", value: "chunk-0" },
    ]),
    true
  );
  assert.equal(
    hasSupabaseAuthCookie([
      { name: "sb-tzlthpcuvohwdbljlody-auth-token", value: "" },
    ]),
    false
  );
  assert.equal(
    hasSupabaseAuthCookie([
      { name: "theme", value: "dark" },
      { name: "sb-other-cookie", value: "abc" },
    ]),
    false
  );
  assert.equal(hasSupabaseAuthCookie([]), false);
});

test("getCachedJwks caches successful responses per origin and trims trailing slashes", async () => {
  resetJwksCacheForTests();
  let calls = 0;

  const mockFetch = (async (input: RequestInfo | URL) => {
    calls += 1;
    assert.equal(
      String(input),
      "https://example.supabase.co/auth/v1/.well-known/jwks.json"
    );
    return new Response(JSON.stringify({ keys: [SAMPLE_KEY] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  const first = await getCachedJwks("https://example.supabase.co/", mockFetch);
  const second = await getCachedJwks("https://example.supabase.co", mockFetch);

  assert.equal(calls, 1);
  assert.deepEqual(first, { keys: [SAMPLE_KEY] });
  assert.deepEqual(second, { keys: [SAMPLE_KEY] });
});

test("getCachedJwks deduplicates concurrent cold-start requests for the same origin", async () => {
  resetJwksCacheForTests();
  let calls = 0;

  const mockFetch = (async () => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 20));
    return new Response(JSON.stringify({ keys: [SAMPLE_KEY] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  const [a, b, c] = await Promise.all([
    getCachedJwks("https://concurrent.supabase.co", mockFetch),
    getCachedJwks("https://concurrent.supabase.co", mockFetch),
    getCachedJwks("https://concurrent.supabase.co/", mockFetch),
  ]);

  assert.equal(calls, 1);
  assert.deepEqual(a, { keys: [SAMPLE_KEY] });
  assert.deepEqual(b, { keys: [SAMPLE_KEY] });
  assert.deepEqual(c, { keys: [SAMPLE_KEY] });
});

test("getCachedJwks does not cache HTTP or network failures and recovers on retry", async () => {
  resetJwksCacheForTests();
  let attempt = 0;

  const mockFetch = (async () => {
    attempt += 1;
    if (attempt === 1) {
      return new Response("Server Error", { status: 500 });
    }
    if (attempt === 2) {
      throw new Error("Network down");
    }
    return new Response(JSON.stringify({ keys: [SAMPLE_KEY] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  const first = await getCachedJwks("https://flaky.supabase.co", mockFetch);
  const second = await getCachedJwks("https://flaky.supabase.co", mockFetch);
  const third = await getCachedJwks("https://flaky.supabase.co", mockFetch);

  assert.equal(attempt, 3);
  assert.equal(first, undefined);
  assert.equal(second, undefined);
  assert.deepEqual(third, { keys: [SAMPLE_KEY] });
});

test("getCachedJwks isolates origins and does not leak cached keys across origins on failure", async () => {
  resetJwksCacheForTests();

  const mockFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.startsWith("https://origin-a.supabase.co")) {
      return new Response(JSON.stringify({ keys: [SAMPLE_KEY] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response("Unavailable", { status: 503 });
  }) as typeof fetch;

  const fromA = await getCachedJwks("https://origin-a.supabase.co", mockFetch);
  const fromB = await getCachedJwks("https://origin-b.supabase.co", mockFetch);

  assert.deepEqual(fromA, { keys: [SAMPLE_KEY] });
  assert.equal(fromB, undefined);
});
