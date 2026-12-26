"use client";

import { useState, type FormEvent } from "react";
import {
  Mic,
  MicOff,
  Send,
  Shield,
  Check,
  Loader2,
  BookmarkCheck,
  Compass,
} from "lucide-react";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { formatRelativeAge } from "@/lib/dates";
import type {
  BriefCard,
  CoachingGear,
  DebriefEntry,
} from "@/types/database";

interface DebriefViewProps {
  initialGear: CoachingGear;
  initialGearReason: string | null;
  initialEntries: DebriefEntry[];
  initialWins: {
    completedCards: BriefCard[];
    winDebriefs: DebriefEntry[];
  };
}

interface TurnFeedback {
  savedVaultCount: number;
  gearShiftedTo?: CoachingGear;
}

const GEAR_META: Record<
  CoachingGear,
  { label: string; description: string; badgeClass: string }
> = {
  chief_of_staff: {
    label: "Chief of Staff",
    description: "Sharp, practical, proactive day-to-day momentum.",
    badgeClass: "border-hairline bg-surface text-ink",
  },
  steady_mate: {
    label: "Steady Mate",
    description: "Low-friction support while energy or sleep is stretched.",
    badgeClass: "border-sage/40 bg-sage-soft text-sage",
  },
  direct_coach: {
    label: "Direct Coach",
    description: "Plain-spoken accountability paired with one concrete repair move.",
    badgeClass: "border-amber/50 bg-amber-soft text-amber",
  },
};

const QUICK_STARTS = [
  "Rough evening",
  "Laura raised something fair",
  "Small win today",
  "End-of-week check-in",
];

export function DebriefView({
  initialGear,
  initialGearReason,
  initialEntries,
  initialWins,
}: DebriefViewProps) {
  const [tab, setTab] = useState<"chat" | "wins">("chat");
  const [gear, setGear] = useState<CoachingGear>(initialGear);
  const [gearReason, setGearReason] = useState<string | null>(initialGearReason);
  const [showGearDetail, setShowGearDetail] = useState(false);
  const [entries, setEntries] = useState<DebriefEntry[]>(initialEntries);
  const [turnMeta, setTurnMeta] = useState<Record<string, TurnFeedback>>({});
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const speech = useSpeechRecognition((transcript) => {
    setDraft((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
  });

  async function submitMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    speech.stop();
    setSending(true);
    setError(null);

    try {
      const res = await fetch("/api/debrief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        entry?: DebriefEntry;
        activeGear?: CoachingGear;
        gearReason?: string | null;
        gearShifted?: boolean;
        savedVaultCount?: number;
        error?: string;
      };

      if (!res.ok || !data.entry) {
        setError(data.error ?? "Could not send debrief. Please try again.");
        return;
      }

      setEntries((prev) => [data.entry!, ...prev]);
      setDraft("");

      if (data.activeGear) {
        setGear(data.activeGear);
        setGearReason(data.gearReason ?? null);
      }

      if ((data.savedVaultCount ?? 0) > 0 || data.gearShifted) {
        setTurnMeta((prev) => ({
          ...prev,
          [data.entry!.id]: {
            savedVaultCount: data.savedVaultCount ?? 0,
            gearShiftedTo: data.gearShifted ? data.activeGear : undefined,
          },
        }));
      }

      if ((data.savedVaultCount ?? 0) > 0) {
        window.dispatchEvent(new CustomEvent("pocketpartner:vault-updated"));
      }
    } catch {
      setError("Network error while reaching your coach.");
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void submitMessage(draft);
  }

  const currentGearMeta = GEAR_META[gear] ?? GEAR_META.chief_of_staff;

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-serif text-[28px] tracking-tight text-ink">
            Debrief
          </h1>

          <button
            type="button"
            onClick={() => setShowGearDetail((v) => !v)}
            aria-expanded={showGearDetail}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${currentGearMeta.badgeClass}`}
          >
            <Compass className="h-3.5 w-3.5" strokeWidth={1.8} />
            <span>{currentGearMeta.label}</span>
          </button>
        </div>

        {showGearDetail && (
          <div className="rounded-2xl border border-hairline bg-surface px-4 py-3 text-xs shadow-sm">
            <p className="font-medium text-ink">
              Active Gear: {currentGearMeta.label}
            </p>
            <p className="mt-1 text-muted">
              {gearReason || currentGearMeta.description}
            </p>
          </div>
        )}

        {/* Segmented Control */}
        <div className="flex rounded-xl border border-hairline bg-surface-subtle p-1">
          <button
            type="button"
            onClick={() => setTab("chat")}
            className={`flex-1 rounded-lg py-2 text-xs font-medium transition-colors ${
              tab === "chat"
                ? "bg-surface text-ink shadow-sm"
                : "text-muted hover:text-ink"
            }`}
          >
            Coach Chat
          </button>
          <button
            type="button"
            onClick={() => setTab("wins")}
            className={`flex-1 rounded-lg py-2 text-xs font-medium transition-colors ${
              tab === "wins"
                ? "bg-surface text-ink shadow-sm"
                : "text-muted hover:text-ink"
            }`}
          >
            Quiet Wins
          </button>
        </div>
      </header>

      {tab === "chat" ? (
        <div className="space-y-4">
          {/* Quick-Start Chips */}
          <div className="flex flex-wrap gap-2">
            {QUICK_STARTS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={sending}
                onClick={() => setDraft(chip + ": ")}
                className="rounded-full border border-hairline bg-surface px-3 py-1.5 text-xs text-muted transition-colors hover:border-navy/40 hover:text-ink"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Composer */}
          <form
            onSubmit={handleFormSubmit}
            className="rounded-2xl border border-hairline bg-surface p-3.5 shadow-sm"
          >
            <textarea
              rows={3}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Talk it out plainly — what landed, what felt off, or what Laura raised..."
              className="w-full resize-none bg-transparent text-sm leading-relaxed text-ink placeholder:text-muted/65 focus:outline-none"
            />

            {speech.interim && (
              <p className="mt-1 text-xs italic text-muted">
                Listening: {speech.interim}
              </p>
            )}

            {(error || speech.error) && (
              <p role="alert" className="mt-2 text-xs text-terracotta">
                {error ?? speech.error}
              </p>
            )}

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-hairline/70 pt-2.5">
              {speech.supported ? (
                <button
                  type="button"
                  onClick={speech.toggle}
                  aria-pressed={speech.listening}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                    speech.listening
                      ? "border-terracotta bg-terracotta-soft text-terracotta"
                      : "border-hairline bg-canvas text-ink hover:bg-surface-subtle"
                  }`}
                >
                  {speech.listening ? (
                    <>
                      <MicOff className="h-4 w-4" strokeWidth={1.75} />
                      <span>Listening...</span>
                    </>
                  ) : (
                    <>
                      <Mic className="h-4 w-4" strokeWidth={1.75} />
                      <span>Speak</span>
                    </>
                  )}
                </button>
              ) : (
                <span className="text-[11px] text-muted">Private journal</span>
              )}

              <button
                type="submit"
                disabled={!draft.trim() || sending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-95 disabled:opacity-50"
              >
                {sending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Thinking...</span>
                  </>
                ) : (
                  <>
                    <span>Send</span>
                    <Send className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Conversation History */}
          <section aria-label="Debrief history" className="space-y-4">
            {entries.length === 0 ? (
              <div className="rounded-2xl border border-hairline bg-surface p-6 text-center">
                <p className="font-serif text-lg text-ink">
                  A quiet place to think straight.
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Share a win, unpack a tense evening, or note something Laura
                  brought up. Your coach remembers patterns and surfaces quiet
                  repair moves.
                </p>
              </div>
            ) : (
              entries.map((entry) => {
                const meta = turnMeta[entry.id];
                return (
                  <article
                    key={entry.id}
                    className="rounded-2xl border border-hairline bg-surface p-4 shadow-sm space-y-3"
                  >
                    <div className="flex items-center justify-between text-[11px] text-muted">
                      <span>You</span>
                      <span>{formatRelativeAge(entry.created_at)}</span>
                    </div>
                    <p className="text-sm leading-relaxed text-ink">
                      {entry.user_message}
                    </p>

                    <div className="rounded-xl border-l-[3px] border-l-navy dark:border-l-amber bg-canvas px-3.5 py-3">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-muted mb-1.5">
                        PocketPartner
                      </p>
                      <p className="whitespace-pre-line text-sm leading-relaxed text-ink/95">
                        {entry.coach_reply}
                      </p>
                    </div>

                    {/* Subtle confirmations for Vault extraction / Gear shift */}
                    {(meta?.savedVaultCount || meta?.gearShiftedTo) && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {meta.savedVaultCount > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sage-soft px-2.5 py-1 text-[11px] font-medium text-sage">
                            <BookmarkCheck className="h-3 w-3" />
                            <span>
                              Saved {meta.savedVaultCount} note
                              {meta.savedVaultCount === 1 ? "" : "s"} to Vault
                            </span>
                          </span>
                        )}
                        {meta.gearShiftedTo && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-medium text-amber">
                            <Shield className="h-3 w-3" />
                            <span>
                              Shifted to {GEAR_META[meta.gearShiftedTo].label}
                            </span>
                          </span>
                        )}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </section>
        </div>
      ) : (
        /* Quiet Wins (30-day log) */
        <section aria-label="Quiet Wins from the last 30 days" className="space-y-3">
          <p className="text-xs text-muted">
            Completed moves and quiet wins from the past 30 days.
          </p>

          {initialWins.completedCards.length === 0 &&
          initialWins.winDebriefs.length === 0 ? (
            <div className="rounded-2xl border border-hairline bg-surface p-6 text-center">
              <p className="font-serif text-lg text-ink">
                Quiet wins will gather here.
              </p>
              <p className="mt-1 text-xs text-muted">
                As you mark cards Done or log small wins in Debrief, they build
                an honest record you can lean on during harder weeks.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {initialWins.completedCards.map((card) => (
                <div
                  key={card.id}
                  className="flex items-start gap-3 rounded-2xl border border-hairline bg-surface p-3.5"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sage-soft text-sage">
                    <Check className="h-3 w-3" strokeWidth={2.2} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-serif text-base leading-snug text-ink">
                      {card.headline}
                    </p>
                    <p className="mt-0.5 text-xs text-muted line-clamp-2">
                      {card.action}
                    </p>
                  </div>
                  {card.completed_at && (
                    <span className="shrink-0 text-[11px] text-muted">
                      {formatRelativeAge(card.completed_at)}
                    </span>
                  )}
                </div>
              ))}

              {initialWins.winDebriefs.map((win) => (
                <div
                  key={win.id}
                  className="flex items-start gap-3 rounded-2xl border border-hairline bg-surface p-3.5"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-terracotta-soft text-terracotta">
                    <Check className="h-3 w-3" strokeWidth={2.2} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-relaxed text-ink">
                      {win.user_message}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-muted">
                    {formatRelativeAge(win.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
