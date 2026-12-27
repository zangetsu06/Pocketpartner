"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Lock, ArrowRight } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isSupabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const supabase = createClient();

      if (mode === "signin") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) {
          setError(signInError.message);
          setLoading(false);
          return;
        }
        router.replace("/");
        return;
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signUpError) {
          setError(signUpError.message);
          setLoading(false);
          return;
        }
        if (data.session) {
          router.replace("/");
          return;
        }
        setMessage(
          "Account created. Check your inbox to confirm your email, then sign in."
        );
        setMode("signin");
        setLoading(false);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please check your configuration."
      );
      setLoading(false);
    }
  }

  return (
    <main className="min-h-dvh bg-canvas text-ink flex flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-surface border border-hairline mb-4">
            <Lock className="h-5 w-5 text-navy dark:text-amber" strokeWidth={1.75} />
          </div>
          <h1 className="font-serif text-3xl tracking-tight text-ink">
            PocketPartner
          </h1>
          <p className="mt-2 text-sm text-muted">
            Private daily brief &amp; grounded relationship coach.
          </p>
        </div>

        <div className="rounded-2xl bg-surface border border-hairline p-6 shadow-sm">
          <div className="mb-5 flex rounded-xl bg-surface-subtle p-1">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError(null);
                setMessage(null);
              }}
              className={`flex-1 rounded-lg py-2 text-sm font-medium transition-colors ${
                mode === "signin"
                  ? "bg-surface text-ink shadow-sm"
                  : "text-muted hover:text-ink"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError(null);
                setMessage(null);
              }}
              className={`flex-1 rounded-lg py-2 text-sm font-medium transition-colors ${
                mode === "signup"
                  ? "bg-surface text-ink shadow-sm"
                  : "text-muted hover:text-ink"
              }`}
            >
              Create account
            </button>
          </div>

          {!isSupabaseConfigured && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-amber/40 bg-amber-soft px-3.5 py-3 text-xs leading-relaxed text-ink"
            >
              <p className="font-medium">Environment variables not configured yet.</p>
              <p className="mt-1 text-muted">
                Add <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, and
                the remaining keys from <code className="font-mono">.env.example</code>{" "}
                in Vercel Project Settings, then redeploy.
              </p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-medium uppercase tracking-wider text-muted mb-1.5"
              >
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-hairline bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-navy focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-medium uppercase tracking-wider text-muted mb-1.5"
              >
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete={
                  mode === "signin" ? "current-password" : "new-password"
                }
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-hairline bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/60 focus:border-navy focus:outline-none"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-terracotta/40 bg-terracotta-soft px-3.5 py-2.5 text-xs text-ink"
              >
                {error}
              </p>
            )}

            {message && (
              <p
                role="status"
                className="rounded-xl border border-sage/40 bg-sage-soft px-3.5 py-2.5 text-xs text-ink"
              >
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || !isSupabaseConfigured}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-navy px-4 py-3 text-sm font-medium text-white transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              <span>
                {loading
                  ? mode === "signin"
                    ? "Signing in..."
                    : "Creating account..."
                  : mode === "signin"
                  ? "Enter PocketPartner"
                  : "Create private account"}
              </span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </form>
        </div>

        <p className="mt-5 text-center text-xs text-muted">
          Single-user private workspace. Partner Drop Box uses its own separate
          link.
        </p>
      </div>
    </main>
  );
}
