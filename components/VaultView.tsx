"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Archive, Trash2, HeartHandshake } from "lucide-react";
import { formatRelativeAge } from "@/lib/dates";
import type { LauraDrop, VaultItem } from "@/types/database";

interface VaultViewProps {
  initialItems: VaultItem[];
  initialDrops: LauraDrop[];
}

type FilterKey = "All" | "Laura" | "Victoria" | "Patrick" | "Family" | "From Laura";

const FILTERS: FilterKey[] = [
  "All",
  "Laura",
  "Victoria",
  "Patrick",
  "Family",
  "From Laura",
];

function subjectPillClass(subject: string): string {
  const s = subject.toLowerCase();
  if (s === "laura") return "bg-terracotta-soft text-terracotta";
  if (s === "victoria" || s === "patrick") return "bg-sage-soft text-sage";
  return "bg-surface-subtle text-muted";
}

function dropTypeLabel(type: LauraDrop["type"]): string {
  if (type === "off_my_plate") return "Off Her Plate";
  if (type === "pulse") return "Quick Pulse";
  return "Hint from Laura";
}

export function VaultView({ initialItems, initialDrops }: VaultViewProps) {
  const router = useRouter();
  const [items, setItems] = useState<VaultItem[]>(initialItems);
  const [drops, setDrops] = useState<LauraDrop[]>(initialDrops);
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterKey>("All");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  useEffect(() => {
    setDrops(initialDrops);
  }, [initialDrops]);

  useEffect(() => {
    const onUpdate = () => {
      router.refresh();
    };
    window.addEventListener("pocketpartner:vault-updated", onUpdate);
    return () =>
      window.removeEventListener("pocketpartner:vault-updated", onUpdate);
  }, [router]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (activeFilter === "From Laura") {
        if (item.source !== "laura_drop") return false;
      } else if (activeFilter !== "All") {
        if (item.subject.toLowerCase() !== activeFilter.toLowerCase()) {
          return false;
        }
      }
      if (!q) return true;
      const inNote = item.note.toLowerCase().includes(q);
      const inSubject = item.subject.toLowerCase().includes(q);
      const inTags = (item.tags ?? []).some((t) => t.toLowerCase().includes(q));
      return inNote || inSubject || inTags;
    });
  }, [items, activeFilter, query]);

  const filteredDrops = useMemo(() => {
    if (activeFilter !== "All" && activeFilter !== "From Laura") {
      return [];
    }
    const q = query.trim().toLowerCase();
    return drops.filter((drop) => {
      if (!q) return true;
      return (
        drop.content.toLowerCase().includes(q) ||
        dropTypeLabel(drop.type).toLowerCase().includes(q)
      );
    });
  }, [drops, activeFilter, query]);

  async function handleVaultAction(
    id: string,
    action: "archive" | "delete",
    kind: "vault_item" | "laura_drop"
  ) {
    setBusyId(id);
    setError(null);
    const prevItems = items;
    const prevDrops = drops;

    if (kind === "vault_item") {
      setItems((curr) => curr.filter((i) => i.id !== id));
    } else {
      setDrops((curr) => curr.filter((d) => d.id !== id));
    }

    try {
      const res = await fetch(`/api/vault/${encodeURIComponent(id)}`, {
        method: action === "delete" ? "DELETE" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, kind }),
      });
      if (!res.ok) {
        setItems(prevItems);
        setDrops(prevDrops);
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Could not update item.");
      }
    } catch {
      setItems(prevItems);
      setDrops(prevDrops);
      setError("Network error while updating Vault.");
    } finally {
      setBusyId(null);
    }
  }

  const totalShown = filteredItems.length + filteredDrops.length;

  return (
    <div className="space-y-5">
      <header className="space-y-3">
        <div>
          <h1 className="font-serif text-[28px] tracking-tight text-ink">
            Vault
          </h1>
          <p className="mt-0.5 text-xs text-muted">
            Quiet details you&apos;ve noticed, plus anything Laura tucked into
            her Drop Box.
          </p>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            strokeWidth={1.75}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes, names, or tags..."
            className="w-full rounded-2xl border border-hairline bg-surface py-2.5 pl-10 pr-4 text-sm text-ink placeholder:text-muted/65 focus:border-navy focus:outline-none"
          />
        </div>

        {/* Filter Pills */}
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {FILTERS.map((filter) => {
            const active = activeFilter === filter;
            return (
              <button
                key={filter}
                type="button"
                onClick={() => setActiveFilter(filter)}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-navy bg-navy text-white"
                    : "border-hairline bg-surface text-muted hover:text-ink"
                }`}
              >
                {filter}
              </button>
            );
          })}
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-terracotta/40 bg-terracotta-soft px-4 py-3 text-xs text-ink"
        >
          {error}
        </div>
      )}

      {totalShown === 0 ? (
        <section className="rounded-2xl border border-hairline bg-surface p-7 text-center">
          <p className="font-serif text-lg text-ink">Nothing here yet.</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Tap the <span className="font-semibold text-ink">+</span> button
            anytime to capture a passing mention, favorite café, or kid
            milestone.
          </p>
        </section>
      ) : (
        <section aria-label="Vault notes" className="space-y-3">
          {/* Laura Drop Box Items */}
          {filteredDrops.map((drop) => (
            <article
              key={`drop-${drop.id}`}
              className="rounded-2xl border border-hairline border-l-[3px] border-l-terracotta bg-surface p-4 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-terracotta-soft px-2.5 py-0.5 text-[11px] font-medium text-terracotta">
                  <HeartHandshake className="h-3 w-3" strokeWidth={1.8} />
                  <span>{dropTypeLabel(drop.type)}</span>
                </span>
                <span className="text-[11px] text-muted">
                  {formatRelativeAge(drop.created_at)}
                </span>
              </div>

              <p className="mt-2.5 text-sm leading-relaxed text-ink">
                {drop.content}
              </p>

              <div className="mt-3 flex items-center justify-between border-t border-hairline/70 pt-2.5">
                <span className="text-[11px] capitalize text-muted">
                  From Laura · {drop.status}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={busyId === drop.id}
                    onClick={() =>
                      handleVaultAction(drop.id, "archive", "laura_drop")
                    }
                    aria-label="Mark handled"
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted hover:bg-surface-subtle hover:text-ink"
                  >
                    <Archive className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Handled</span>
                  </button>
                </div>
              </div>
            </article>
          ))}

          {/* Standard Vault Items */}
          {filteredItems.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl border border-hairline bg-surface p-4 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${subjectPillClass(
                    item.subject
                  )}`}
                >
                  {item.subject}
                </span>
                <span className="text-[11px] text-muted">
                  {formatRelativeAge(item.created_at)}
                </span>
              </div>

              <p className="mt-2.5 text-sm leading-relaxed text-ink">
                {item.note}
              </p>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline/70 pt-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {(item.tags ?? []).map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md bg-surface-subtle px-2 py-0.5 text-[11px] text-muted"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() =>
                      handleVaultAction(item.id, "archive", "vault_item")
                    }
                    aria-label="Archive note"
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted hover:bg-surface-subtle hover:text-ink"
                  >
                    <Archive className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Archive</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() =>
                      handleVaultAction(item.id, "delete", "vault_item")
                    }
                    aria-label="Delete note"
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted hover:bg-terracotta-soft hover:text-terracotta"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
