"use client";

import { useState, type FormEvent } from "react";
import { Sparkles, Inbox, CloudRain, Check, ArrowLeft, Loader2 } from "lucide-react";
import type { LauraDropType } from "@/types/database";

interface DropBoxClientProps {
  token: string;
}

const DEFAULT_PULSE_TEXT =
  "Heads-up: I'm feeling stretched thin this week";

export function DropBoxClient({ token }: DropBoxClientProps) {
  const [selected, setSelected] = useState<LauraDropType | null>(null);
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendDrop(type: LauraDropType, text: string) {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/drop/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          content: text.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not send right now. Please try again.");
        return;
      }
      setContent("");
      setSelected(null);
      setSubmitted(true);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleFormSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected || submitting) return;
    const textToSend =
      selected === "pulse"
        ? content.trim() || DEFAULT_PULSE_TEXT
        : content.trim();
    if (!textToSend) return;
    void sendDrop(selected, textToSend);
  }

  return (
    <main className="min-h-dvh bg-canvas text-ink flex flex-col justify-center px-5 py-10">
      <div className="mx-auto w-full max-w-md space-y-6">
        <header className="space-y-1.5 text-center">
          <p className="text-[11px] font-medium uppercase tracking-widest text-terracotta">
            Private Drop Box
          </p>
          <h1 className="font-serif text-3xl tracking-tight text-ink">
            Leave a quiet note
          </h1>
          <p className="text-sm text-muted">
            No login, no trackers. Just a simple place to drop a hint, hand
            something off, or signal a heavy week.
          </p>
        </header>

        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-terracotta/40 bg-terracotta-soft px-4 py-3 text-xs text-ink"
          >
            {error}
          </div>
        )}

        {submitted ? (
          <section className="rounded-2xl border border-hairline bg-surface p-8 text-center shadow-sm space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-sage-soft text-sage">
              <Check className="h-6 w-6" strokeWidth={2} />
            </div>
            <div>
              <h2 className="font-serif text-2xl text-ink">
                Tucked away safely.
              </h2>
              <p className="mt-1.5 text-sm text-muted">
                It&apos;s been received quietly on the other side.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSubmitted(false)}
              className="mt-2 inline-flex items-center justify-center rounded-xl border border-hairline bg-canvas px-4 py-2.5 text-xs font-medium text-ink hover:bg-surface-subtle"
            >
              Drop another note
            </button>
          </section>
        ) : !selected ? (
          <section aria-label="Drop Box options" className="space-y-3.5">
            {/* 1. Drop a Hint */}
            <button
              type="button"
              onClick={() => {
                setSelected("hint");
                setContent("");
                setError(null);
              }}
              className="w-full rounded-2xl border border-hairline border-l-[3px] border-l-terracotta bg-surface p-5 text-left shadow-sm transition-colors hover:bg-surface-subtle/40 active:scale-[0.99]"
            >
              <div className="flex items-start gap-3.5">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-terracotta-soft text-terracotta">
                  <Sparkles className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h2 className="font-serif text-xl leading-snug text-ink">
                    Drop a Hint
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Something you&apos;d love, noticed in a shop, or want
                    remembered for a future surprise.
                  </p>
                </div>
              </div>
            </button>

            {/* 2. Take This Off My Plate */}
            <button
              type="button"
              onClick={() => {
                setSelected("off_my_plate");
                setContent("");
                setError(null);
              }}
              className="w-full rounded-2xl border border-hairline border-l-[3px] border-l-navy bg-surface p-5 text-left shadow-sm transition-colors hover:bg-surface-subtle/40 active:scale-[0.99]"
            >
              <div className="flex items-start gap-3.5">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-subtle text-navy dark:text-amber">
                  <Inbox className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h2 className="font-serif text-xl leading-snug text-ink">
                    Take This Off My Plate
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Hand off an errand, booking, admin job, or mental-load task
                    without having to chase it.
                  </p>
                </div>
              </div>
            </button>

            {/* 3. Quick Pulse */}
            <button
              type="button"
              onClick={() => {
                setSelected("pulse");
                setContent("");
                setError(null);
              }}
              className="w-full rounded-2xl border border-hairline border-l-[3px] border-l-sage bg-surface p-5 text-left shadow-sm transition-colors hover:bg-surface-subtle/40 active:scale-[0.99]"
            >
              <div className="flex items-start gap-3.5">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sage-soft text-sage">
                  <CloudRain className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h2 className="font-serif text-xl leading-snug text-ink">
                    Quick Pulse
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    &ldquo;Heads-up: I&apos;m feeling stretched thin this
                    week.&rdquo;
                  </p>
                </div>
              </div>
            </button>
          </section>
        ) : (
          <section className="rounded-2xl border border-hairline bg-surface p-5 shadow-sm space-y-4">
            <button
              type="button"
              onClick={() => {
                setSelected(null);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Back</span>
            </button>

            <div>
              <h2 className="font-serif text-2xl text-ink">
                {selected === "hint"
                  ? "Drop a Hint"
                  : selected === "off_my_plate"
                  ? "Take This Off My Plate"
                  : "Quick Pulse"}
              </h2>
              <p className="mt-1 text-xs text-muted">
                {selected === "hint"
                  ? "Tuck it away now — it will resurface quietly later."
                  : selected === "off_my_plate"
                  ? "Write what needs handling and any helpful detail."
                  : "Send a quiet heads-up so the week shifts into lighter, more supportive mode."}
              </p>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-4">
              {selected === "pulse" ? (
                <>
                  <div className="rounded-xl border border-sage/35 bg-sage-soft px-3.5 py-3 text-sm text-ink">
                    &ldquo;{DEFAULT_PULSE_TEXT}&rdquo;
                  </div>
                  <textarea
                    rows={2}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Optional: add a quick word on what would help most..."
                    className="w-full resize-none rounded-xl border border-hairline bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/65 focus:border-navy focus:outline-none"
                  />
                </>
              ) : (
                <textarea
                  rows={4}
                  required
                  autoFocus
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder={
                    selected === "hint"
                      ? "e.g. Loved the linen throw at that shop on Gertrude St, or craving a quiet Saturday brunch..."
                      : "e.g. Book Victoria's dentist checkup, sort out the car service, pick up nappies..."
                  }
                  className="w-full resize-none rounded-xl border border-hairline bg-canvas px-3.5 py-3 text-sm text-ink placeholder:text-muted/65 focus:border-navy focus:outline-none"
                />
              )}

              <button
                type="submit"
                disabled={
                  submitting || (selected !== "pulse" && !content.trim())
                }
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-terracotta px-4 py-3 text-sm font-medium text-white transition-opacity hover:opacity-95 disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {submitting
                    ? "Sending..."
                    : selected === "pulse"
                    ? "Send Quick Pulse"
                    : "Tuck it away"}
                </span>
              </button>
            </form>
          </section>
        )}
      </div>
    </main>
  );
}
