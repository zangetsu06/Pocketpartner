"use client";

import { useEffect, useState } from "react";
import {
  Check,
  RefreshCw,
  X,
  Copy,
  ChevronDown,
  ChevronUp,
  BookOpen,
  Sparkles,
  Loader2,
  CloudRain,
  Clock,
  Sun,
} from "lucide-react";
import type {
  BriefCard,
  CardAccent,
  CardSlot,
  DailyBrief,
  HomeWeather,
  TimingWindow,
} from "@/types/database";

interface TodayViewProps {
  initialDateLabel: string;
  initialWeather: HomeWeather;
  initialBrief: DailyBrief | null;
  initialCards: BriefCard[];
  displayName: string | null;
}

const WEATHER_OPTIONS: {
  value: HomeWeather;
  label: string;
  hint: string;
}[] = [
  { value: "survival", label: "Survival", hint: "Low energy · 2 minimal cards" },
  { value: "busy", label: "Busy", hint: "Full week · crisp moves" },
  { value: "good", label: "Good", hint: "Steady bandwidth · 3 cards" },
];

const TIMING_LABELS: Record<TimingWindow, string> = {
  morning: "Morning",
  commute_in: "Commute in",
  midday: "Midday",
  commute_home: "Commute home",
  evening_handoff: "Evening handoff",
  after_bedtime: "After bedtime",
  weekend_block: "Weekend block",
};

const SLOT_LABELS: Record<CardSlot, string> = {
  for_laura: "For Laura",
  dad_moment: "Dad Moment",
  vault_resurface: "From Vault",
  off_her_plate: "Off Her Plate",
  repair_action: "Repair Move",
};

function accentBarClass(accent: CardAccent): string {
  switch (accent) {
    case "terracotta":
      return "border-l-[3px] border-l-terracotta";
    case "sage":
      return "border-l-[3px] border-l-sage";
    case "navy_amber":
      return "border-l-[3px] border-l-amber";
  }
}

function slotPillClass(accent: CardAccent): string {
  switch (accent) {
    case "terracotta":
      return "bg-terracotta-soft text-terracotta";
    case "sage":
      return "bg-sage-soft text-sage";
    case "navy_amber":
      return "bg-amber-soft text-amber";
  }
}

function WeatherIcon({ weather }: { weather: HomeWeather }) {
  if (weather === "survival") {
    return <CloudRain className="h-3.5 w-3.5 text-amber" strokeWidth={1.8} />;
  }
  if (weather === "busy") {
    return <Clock className="h-3.5 w-3.5 text-terracotta" strokeWidth={1.8} />;
  }
  return <Sun className="h-3.5 w-3.5 text-sage" strokeWidth={1.8} />;
}

export function TodayView({
  initialDateLabel,
  initialWeather,
  initialBrief,
  initialCards,
  displayName,
}: TodayViewProps) {
  const [weather, setWeather] = useState<HomeWeather>(initialWeather);
  const [weatherPickerOpen, setWeatherPickerOpen] = useState(false);
  const [brief, setBrief] = useState<DailyBrief | null>(initialBrief);
  const [cards, setCards] = useState<BriefCard[]>(initialCards);
  const [generating, setGenerating] = useState(false);
  const [swappingId, setSwappingId] = useState<string | null>(null);
  const [busyCardId, setBusyCardId] = useState<string | null>(null);
  const [expandedScripts, setExpandedScripts] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [readOpen, setReadOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!readOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setReadOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [readOpen]);

  async function generateBrief(options?: {
    homeWeather?: HomeWeather;
    forceRegenerate?: boolean;
  }) {
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/brief/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          homeWeather: options?.homeWeather ?? weather,
          forceRegenerate: options?.forceRegenerate ?? false,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        brief?: DailyBrief;
        cards?: BriefCard[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Unable to generate today's brief right now.");
        return;
      }
      if (data.brief) setBrief(data.brief);
      if (Array.isArray(data.cards)) setCards(data.cards);
    } catch {
      setError("Network error while generating today's brief.");
    } finally {
      setGenerating(false);
    }
  }

  async function handleWeatherSelect(nextWeather: HomeWeather) {
    setWeatherPickerOpen(false);
    if (nextWeather === weather && brief) return;
    const previous = weather;
    setWeather(nextWeather);
    setError(null);

    try {
      const profileRes = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ home_weather: nextWeather }),
      });
      if (!profileRes.ok) {
        setWeather(previous);
        setError("Could not update Home Weather.");
        return;
      }
      await generateBrief({ homeWeather: nextWeather, forceRegenerate: true });
    } catch {
      setWeather(previous);
      setError("Network error updating Home Weather.");
    }
  }

  async function handleCardStatus(cardId: string, action: "done" | "not_today") {
    setBusyCardId(cardId);
    setError(null);

    const prevCards = cards;
    setCards((current) =>
      current.map((card) =>
        card.id === cardId
          ? {
              ...card,
              status: action,
              completed_at: action === "done" ? new Date().toISOString() : null,
            }
          : card
      )
    );

    try {
      const res = await fetch("/api/brief/card-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardId, action }),
      });
      if (!res.ok) {
        setCards(prevCards);
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Could not update card.");
      }
    } catch {
      setCards(prevCards);
      setError("Network error updating card.");
    } finally {
      setBusyCardId(null);
    }
  }

  async function handleSwap(cardId: string) {
    if (swappingId) return;
    setSwappingId(cardId);
    setError(null);
    try {
      const res = await fetch("/api/brief/swap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        card?: BriefCard;
        error?: string;
      };
      if (!res.ok || !data.card) {
        setError(data.error ?? "Could not swap card right now.");
        return;
      }
      setCards((current) =>
        current.map((c) => (c.id === cardId ? data.card! : c))
      );
    } catch {
      setError("Network error swapping card.");
    } finally {
      setSwappingId(null);
    }
  }

  async function handleCopyScript(cardId: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(cardId);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === cardId ? null : prev));
      }, 2000);
    } catch {
      // Fallback ignored quietly
    }
  }

  const visibleCards = cards.filter(
    (c) => c.status !== "not_today" && c.status !== "swapped"
  );
  const weatherLabel =
    WEATHER_OPTIONS.find((w) => w.value === weather)?.label ?? "Busy";

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-muted">
              {initialDateLabel}
            </p>
            <h1 className="mt-1 font-serif text-[28px] leading-tight tracking-tight text-ink">
              {brief?.brief_header?.greeting ??
                `Good morning${displayName ? `, ${displayName}` : ""}.`}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setWeatherPickerOpen((open) => !open)}
            aria-expanded={weatherPickerOpen}
            className="mt-1 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-surface px-3 py-1.5 text-xs font-medium text-ink shadow-sm transition-colors hover:bg-surface-subtle"
          >
            <WeatherIcon weather={weather} />
            <span>{weatherLabel}</span>
            <ChevronDown className="h-3.5 w-3.5 text-muted" strokeWidth={1.75} />
          </button>
        </div>

        {brief?.brief_header?.tone_summary && (
          <p className="text-sm leading-relaxed text-muted">
            {brief.brief_header.tone_summary}
          </p>
        )}

        {/* Inline 1-tap Home Weather Selector */}
        {weatherPickerOpen && (
          <div className="rounded-2xl border border-hairline bg-surface p-3 shadow-sm">
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-muted">
              Home Weather · adjusts today&apos;s brief
            </p>
            <div className="grid grid-cols-3 gap-2">
              {WEATHER_OPTIONS.map((opt) => {
                const active = opt.value === weather;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={generating}
                    onClick={() => handleWeatherSelect(opt.value)}
                    className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors ${
                      active
                        ? "border-navy bg-surface-subtle text-ink"
                        : "border-hairline bg-canvas text-muted hover:text-ink"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                      <WeatherIcon weather={opt.value} />
                      {opt.label}
                    </span>
                    <span className="mt-0.5 text-[10px] leading-snug text-muted">
                      {opt.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-terracotta/40 bg-terracotta-soft px-4 py-3 text-xs text-ink"
        >
          {error}
        </div>
      )}

      {/* Conditional Priority Banner */}
      {brief?.brief_header?.priority_banner && (
        <section
          aria-label="Priority note"
          className="rounded-2xl border border-amber/40 bg-navy px-4 py-3.5 text-[#F1EFEA] shadow-sm"
        >
          <p className="text-[11px] font-semibold uppercase tracking-widest text-amber">
            {brief.brief_header.priority_banner.label}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[#F1EFEA]/95">
            {brief.brief_header.priority_banner.message}
          </p>
        </section>
      )}

      {/* Brief Cards or Empty State */}
      {!brief ? (
        <section className="rounded-2xl border border-hairline bg-surface p-7 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-surface-subtle">
            <Sparkles className="h-5 w-5 text-terracotta" strokeWidth={1.75} />
          </div>
          <h2 className="font-serif text-xl text-ink">
            Ready for your morning brief
          </h2>
          <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-muted">
            One calm 60-second plan tailored to today&apos;s rhythm, Home Weather,
            and what matters most to Laura and the kids.
          </p>
          <button
            type="button"
            disabled={generating}
            onClick={() => generateBrief()}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-navy px-5 py-3 text-sm font-medium text-white transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Preparing brief...</span>
              </>
            ) : (
              <span>Generate Today&apos;s Brief</span>
            )}
          </button>
        </section>
      ) : (
        <>
          {generating && (
            <div className="flex items-center gap-2 rounded-2xl border border-hairline bg-surface px-4 py-3 text-xs text-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-navy dark:text-amber" />
              <span>Refreshing today&apos;s brief for {weatherLabel} weather...</span>
            </div>
          )}

          <section aria-label="Today's brief cards" className="space-y-3.5">
            {visibleCards.length === 0 ? (
              <div className="rounded-2xl border border-hairline bg-surface p-6 text-center">
                <p className="font-serif text-lg text-ink">
                  Deck cleared for today.
                </p>
                <p className="mt-1 text-xs text-muted">
                  Take the rest of the day at a steady pace.
                </p>
              </div>
            ) : (
              visibleCards.map((card) => {
                const isDone = card.status === "done";
                const isSwapping = swappingId === card.id;
                const isBusy = busyCardId === card.id;
                const scriptExpanded = Boolean(expandedScripts[card.id]);

                return (
                  <article
                    key={card.id}
                    className={`rounded-2xl border border-hairline bg-surface p-4 shadow-sm transition-opacity ${accentBarClass(
                      card.accent
                    )} ${isDone ? "opacity-65" : "opacity-100"}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${slotPillClass(
                          card.accent
                        )}`}
                      >
                        {SLOT_LABELS[card.slot] ?? card.slot}
                      </span>
                      <span className="text-[11px] font-medium text-muted">
                        {TIMING_LABELS[card.timing_window] ?? card.timing_window}
                      </span>
                    </div>

                    <h2
                      className={`mt-2.5 font-serif text-[20px] leading-snug text-ink ${
                        isDone ? "line-through decoration-muted/60" : ""
                      }`}
                    >
                      {card.headline}
                    </h2>

                    <p className="mt-2 text-sm leading-relaxed text-ink/90">
                      {card.action}
                    </p>

                    <p className="mt-2 text-xs leading-relaxed text-muted">
                      {card.why_it_lands}
                    </p>

                    {/* Collapsible optional_script */}
                    {card.optional_script && (
                      <div className="mt-3 rounded-xl border border-hairline bg-canvas/80 px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedScripts((prev) => ({
                                ...prev,
                                [card.id]: !prev[card.id],
                              }))
                            }
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"
                          >
                            <span>Words you could use</span>
                            {scriptExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>

                          {scriptExpanded && (
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyScript(card.id, card.optional_script!)
                              }
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-ink hover:bg-surface-subtle"
                            >
                              {copiedId === card.id ? (
                                <>
                                  <Check className="h-3 w-3 text-sage" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3 text-muted" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>

                        {scriptExpanded && (
                          <p className="mt-2 border-t border-hairline pt-2 text-xs leading-relaxed text-ink">
                            &ldquo;{card.optional_script}&rdquo;
                          </p>
                        )}
                      </div>
                    )}

                    {/* Inline Card Actions */}
                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-hairline/70 pt-3">
                      <button
                        type="button"
                        disabled={isDone || isBusy || isSwapping}
                        onClick={() => handleCardStatus(card.id, "done")}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors ${
                          isDone
                            ? "bg-sage-soft text-sage"
                            : "bg-surface-subtle text-ink hover:bg-sage-soft hover:text-sage"
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" strokeWidth={2} />
                        <span>{isDone ? "Done" : "Done"}</span>
                      </button>

                      {!isDone && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isSwapping || isBusy}
                            onClick={() => handleSwap(card.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs font-medium text-muted transition-colors hover:text-ink disabled:opacity-50"
                          >
                            <RefreshCw
                              className={`h-3.5 w-3.5 ${
                                isSwapping ? "animate-spin" : ""
                              }`}
                              strokeWidth={1.75}
                            />
                            <span>{isSwapping ? "Swapping..." : "Swap"}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy || isSwapping}
                            onClick={() =>
                              handleCardStatus(card.id, "not_today")
                            }
                            className="inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium text-muted transition-colors hover:bg-surface-subtle hover:text-ink disabled:opacity-50"
                          >
                            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span>Not today</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </section>

          {/* Collapsed 2-Minute Read Card */}
          {brief.two_min_read && (
            <section aria-label="2-Minute Read">
              <button
                type="button"
                onClick={() => setReadOpen(true)}
                className="w-full rounded-2xl border border-hairline bg-surface p-4 text-left shadow-sm transition-colors hover:bg-surface-subtle/50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">
                    <BookOpen className="h-3.5 w-3.5 text-terracotta" strokeWidth={1.75} />
                    <span>2-Minute Read · {brief.two_min_read.topic_tag}</span>
                  </span>
                  <span className="text-xs font-medium text-terracotta">
                    Read
                  </span>
                </div>
                <h3 className="mt-2 font-serif text-lg leading-snug text-ink">
                  {brief.two_min_read.headline}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted line-clamp-2">
                  {brief.two_min_read.hook}
                </p>
              </button>
            </section>
          )}
        </>
      )}

      {/* Slide-over 2-Minute Read Sheet */}
      {readOpen && brief?.two_min_read && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="two-min-read-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setReadOpen(false);
          }}
        >
          <div className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-hairline bg-surface px-6 pt-5 pb-8 shadow-xl">
            <div className="mb-4 flex items-center justify-between gap-3">
              <span className="text-[11px] font-medium uppercase tracking-widest text-terracotta">
                2-Minute Read · {brief.two_min_read.topic_tag}
              </span>
              <button
                type="button"
                onClick={() => setReadOpen(false)}
                aria-label="Close reader"
                className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-surface-subtle hover:text-ink"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <h2
              id="two-min-read-title"
              className="font-serif text-2xl leading-snug text-ink"
            >
              {brief.two_min_read.headline}
            </h2>

            <p className="mt-2 text-sm font-medium leading-relaxed text-muted">
              {brief.two_min_read.hook}
            </p>

            <div className="mt-5 space-y-4 text-[15px] leading-7 text-ink/90">
              {brief.two_min_read.body_paragraphs.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>

            <div className="mt-6 rounded-2xl border border-amber/35 bg-amber-soft p-4">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-amber">
                One Tiny Try Today
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink">
                {brief.two_min_read.one_tiny_try}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
