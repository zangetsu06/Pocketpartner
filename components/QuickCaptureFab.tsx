"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Plus, Mic, MicOff, X, Check, Loader2 } from "lucide-react";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";

export function QuickCaptureFab() {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const speech = useSpeechRecognition((transcript) => {
    setNote((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
  });

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 60);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        speech.stop();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, speech]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = note.trim();
    if (!cleaned || saving) return;

    speech.stop();
    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/vault/capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText: cleaned }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        item?: unknown;
      };

      if (!res.ok) {
        setError(data.error ?? "Could not save note. Please try again.");
        return;
      }

      setNote("");
      setOpen(false);
      setToast("Saved to Vault");
      window.dispatchEvent(new CustomEvent("pocketpartner:vault-updated"));
    } catch {
      setError("Network error while saving to Vault.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 z-50 -translate-x-1/2 bottom-nav-offset mb-14 flex items-center gap-2 rounded-full border border-hairline bg-surface px-4 py-2 text-xs font-medium text-ink shadow-md"
        >
          <Check className="h-3.5 w-3.5 text-sage" strokeWidth={2.2} />
          <span>{toast}</span>
        </div>
      )}

      <div className="pointer-events-none fixed inset-x-0 z-30 bottom-nav-offset">
        <div className="mx-auto flex max-w-lg justify-end px-4">
          <button
            type="button"
            onClick={() => {
              setError(null);
              setOpen(true);
            }}
            aria-label="Quick capture to Vault"
            className="pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full bg-navy text-white shadow-md transition-transform active:scale-95 hover:opacity-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber"
          >
            <Plus className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>
      </div>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-capture-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              speech.stop();
              setOpen(false);
            }
          }}
        >
          <div className="w-full max-w-lg rounded-t-3xl border-t border-x border-hairline bg-surface px-5 pt-4 pb-safe shadow-xl">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-hairline" />

            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2
                  id="quick-capture-title"
                  className="font-serif text-lg text-ink"
                >
                  Quick Capture
                </h2>
                <p className="text-xs text-muted">
                  Jot a detail about Laura, the kids, or home. Auto-tagged for
                  later.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  speech.stop();
                  setOpen(false);
                }}
                aria-label="Close quick capture"
                className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-surface-subtle hover:text-ink"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3 pb-3">
              <div className="relative">
                <textarea
                  ref={textareaRef}
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Laura mentioned loving the new bakery on High St, or Patrick is obsessed with diggers this week..."
                  className="w-full resize-none rounded-2xl border border-hairline bg-canvas px-4 py-3 text-sm text-ink placeholder:text-muted/65 focus:border-navy focus:outline-none"
                />
                {speech.interim && (
                  <p className="mt-1 px-1 text-xs italic text-muted">
                    Listening: {speech.interim}
                  </p>
                )}
              </div>

              {(error || speech.error) && (
                <p role="alert" className="text-xs text-terracotta">
                  {error ?? speech.error}
                </p>
              )}

              <div className="flex items-center justify-between gap-3">
                {speech.supported ? (
                  <button
                    type="button"
                    onClick={speech.toggle}
                    aria-pressed={speech.listening}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium transition-colors ${
                      speech.listening
                        ? "border-terracotta bg-terracotta-soft text-terracotta"
                        : "border-hairline bg-canvas text-ink hover:bg-surface-subtle"
                    }`}
                  >
                    {speech.listening ? (
                      <>
                        <MicOff className="h-4 w-4" strokeWidth={1.75} />
                        <span>Stop mic</span>
                      </>
                    ) : (
                      <>
                        <Mic className="h-4 w-4" strokeWidth={1.75} />
                        <span>Voice note</span>
                      </>
                    )}
                  </button>
                ) : (
                  <span className="text-xs text-muted">Type to save</span>
                )}

                <button
                  type="submit"
                  disabled={!note.trim() || saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-xs font-medium text-white transition-opacity hover:opacity-95 disabled:opacity-50"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{saving ? "Saving..." : "Save to Vault"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
