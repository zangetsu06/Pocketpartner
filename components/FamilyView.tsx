"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  BellRing,
  Check,
  Copy,
  ExternalLink,
  RefreshCw,
  LogOut,
  Loader2,
  Heart,
  Baby,
  CalendarDays,
  Link2,
} from "lucide-react";
import {
  calculateAgeYearsMonths,
  DEFAULT_TIMEZONE,
  normalizeTimeForInput,
} from "@/lib/dates";
import type {
  DayType,
  FamilyMember,
  Profile,
  WeeklyRhythmRow,
} from "@/types/database";

interface FamilyViewProps {
  initialProfile: Profile;
  initialMembers: FamilyMember[];
  initialRhythm: WeeklyRhythmRow[];
  initialPushCount: number;
  appUrl: string;
}

const ORDERED_DAYS: { dayOfWeek: number; short: string; full: string }[] = [
  { dayOfWeek: 1, short: "Mon", full: "Monday" },
  { dayOfWeek: 2, short: "Tue", full: "Tuesday" },
  { dayOfWeek: 3, short: "Wed", full: "Wednesday" },
  { dayOfWeek: 4, short: "Thu", full: "Thursday" },
  { dayOfWeek: 5, short: "Fri", full: "Friday" },
  { dayOfWeek: 6, short: "Sat", full: "Saturday" },
  { dayOfWeek: 0, short: "Sun", full: "Sunday" },
];

const DAY_TYPE_CYCLE: DayType[] = ["office", "wfh", "weekend"];

const DAY_TYPE_META: Record<DayType, { label: string; badge: string }> = {
  office: { label: "Office", badge: "bg-navy text-white" },
  wfh: { label: "WFH", badge: "bg-sage-soft text-sage" },
  weekend: { label: "Weekend", badge: "bg-terracotta-soft text-terracotta" },
};

function fieldToText(val: string | string[] | null | undefined): string {
  if (!val) return "";
  if (Array.isArray(val)) return val.join(", ");
  return val;
}

function textToField(
  text: string,
  original: string | string[] | null | undefined
): string | string[] | null {
  const trimmed = text.trim();
  if (Array.isArray(original)) {
    return trimmed
      ? trimmed
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
  }
  return trimmed || null;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function FamilyView({
  initialProfile,
  initialMembers,
  initialRhythm,
  initialPushCount,
  appUrl,
}: FamilyViewProps) {
  const router = useRouter();
  const [members, setMembers] = useState<FamilyMember[]>(initialMembers);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [memberDraft, setMemberDraft] = useState<{
    name: string;
    birthdate: string;
    likes: string;
    stressors_or_milestones: string;
    notes: string;
  }>({
    name: "",
    birthdate: "",
    likes: "",
    stressors_or_milestones: "",
    notes: "",
  });
  const [savingMember, setSavingMember] = useState(false);

  const [rhythm, setRhythm] = useState<WeeklyRhythmRow[]>(initialRhythm);
  const [morningTime, setMorningTime] = useState(
    normalizeTimeForInput(initialProfile.morning_push_time, "06:45")
  );
  const [officeTime, setOfficeTime] = useState(
    normalizeTimeForInput(initialProfile.office_transition_time, "17:15")
  );
  const [wfhTime, setWfhTime] = useState(
    normalizeTimeForInput(initialProfile.wfh_transition_time, "17:00")
  );
  const [timezone, setTimezone] = useState(
    initialProfile.timezone || DEFAULT_TIMEZONE
  );
  const [savingTimes, setSavingTimes] = useState(false);
  const [timesSaved, setTimesSaved] = useState(false);

  const [dropboxToken, setDropboxToken] = useState(initialProfile.dropbox_token);
  const [copiedDrop, setCopiedDrop] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [rotatingToken, setRotatingToken] = useState(false);

  const [pushSupported, setPushSupported] = useState(false);
  const [pushPermission, setPushPermission] = useState<string>("default");
  const [pushSubscribedCount, setPushSubscribedCount] =
    useState(initialPushCount);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushStatusMsg, setPushStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const supported =
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;
    setPushSupported(supported);
    if (supported) {
      setPushPermission(Notification.permission);
    }
  }, []);

  const resolvedOrigin =
    appUrl || (typeof window !== "undefined" ? window.location.origin : "");
  const dropboxUrl = `${resolvedOrigin.replace(/\/$/, "")}/drop/${dropboxToken}`;

  function startEditingMember(member: FamilyMember) {
    setEditingMemberId(member.id);
    setMemberDraft({
      name: member.name,
      birthdate: member.birthdate ?? "",
      likes: fieldToText(member.likes),
      stressors_or_milestones: fieldToText(member.stressors_or_milestones),
      notes: member.notes ?? "",
    });
  }

  async function saveMember(original: FamilyMember) {
    setSavingMember(true);
    setError(null);
    try {
      const payload = {
        id: original.id,
        name: memberDraft.name.trim() || original.name,
        birthdate: memberDraft.birthdate.trim() || null,
        likes: textToField(memberDraft.likes, original.likes),
        stressors_or_milestones: textToField(
          memberDraft.stressors_or_milestones,
          original.stressors_or_milestones
        ),
        notes: memberDraft.notes.trim() || null,
      };

      const res = await fetch("/api/family/member", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        member?: FamilyMember;
        error?: string;
      };
      if (!res.ok || !data.member) {
        setError(data.error ?? "Could not save profile.");
        return;
      }
      setMembers((curr) =>
        curr.map((m) => (m.id === original.id ? data.member! : m))
      );
      setEditingMemberId(null);
    } catch {
      setError("Network error saving family profile.");
    } finally {
      setSavingMember(false);
    }
  }

  async function cycleDayType(dayOfWeek: number) {
    const existing = rhythm.find((r) => r.day_of_week === dayOfWeek);
    const currentType: DayType =
      existing?.day_type ??
      (dayOfWeek === 0 || dayOfWeek === 6 ? "weekend" : "office");
    const nextType =
      DAY_TYPE_CYCLE[(DAY_TYPE_CYCLE.indexOf(currentType) + 1) % DAY_TYPE_CYCLE.length];

    const prevRhythm = rhythm;
    if (existing) {
      setRhythm((curr) =>
        curr.map((r) =>
          r.day_of_week === dayOfWeek ? { ...r, day_type: nextType } : r
        )
      );
    } else {
      setRhythm((curr) => [
        ...curr,
        {
          id: `temp-${dayOfWeek}`,
          user_id: initialProfile.id,
          day_of_week: dayOfWeek,
          day_type: nextType,
        },
      ]);
    }

    try {
      const res = await fetch("/api/family/rhythm", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ day_of_week: dayOfWeek, day_type: nextType }),
      });
      if (!res.ok) {
        setRhythm(prevRhythm);
        setError("Could not update weekly rhythm.");
      }
    } catch {
      setRhythm(prevRhythm);
      setError("Network error updating weekly rhythm.");
    }
  }

  async function saveScheduleTimes() {
    setSavingTimes(true);
    setTimesSaved(false);
    setError(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          morning_push_time: morningTime,
          office_transition_time: officeTime,
          wfh_transition_time: wfhTime,
          timezone: timezone.trim() || DEFAULT_TIMEZONE,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Could not save schedule times.");
        return;
      }
      setTimesSaved(true);
      window.setTimeout(() => setTimesSaved(false), 2200);
    } catch {
      setError("Network error saving schedule times.");
    } finally {
      setSavingTimes(false);
    }
  }

  async function handleEnablePush() {
    setPushBusy(true);
    setPushStatusMsg(null);
    setError(null);

    try {
      const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!vapidPublicKey) {
        setError("Push notifications are not configured (missing VAPID public key).");
        return;
      }

      const permission = await Notification.requestPermission();
      setPushPermission(permission);
      if (permission !== "granted") {
        setPushStatusMsg("Notifications are currently blocked in browser settings.");
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
      });
      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const json = subscription.toJSON();
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: json.keys,
          userAgent: navigator.userAgent,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not save push subscription.");
        return;
      }

      setPushSubscribedCount((c) => Math.max(1, c));
      setPushStatusMsg("Push notifications enabled on this device.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not enable push notifications."
      );
    } finally {
      setPushBusy(false);
    }
  }

  async function handleSendTestPush() {
    setPushBusy(true);
    setPushStatusMsg(null);
    setError(null);
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as {
        sent?: number;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Could not send test notification.");
        return;
      }
      setPushStatusMsg(
        data.sent && data.sent > 0
          ? "Discreet test push sent."
          : "No active push subscriptions found. Enable push first."
      );
    } catch {
      setError("Network error sending test push.");
    } finally {
      setPushBusy(false);
    }
  }

  async function handleCopyDropLink() {
    try {
      await navigator.clipboard.writeText(dropboxUrl);
      setCopiedDrop(true);
      window.setTimeout(() => setCopiedDrop(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  async function handleRotateToken() {
    setRotatingToken(true);
    setError(null);
    try {
      const res = await fetch("/api/profile/rotate-token", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as {
        dropbox_token?: string;
        error?: string;
      };
      if (!res.ok || !data.dropbox_token) {
        setError(data.error ?? "Could not rotate Drop Box link.");
        return;
      }
      setDropboxToken(data.dropbox_token);
      setConfirmRotate(false);
    } catch {
      setError("Network error rotating token.");
    } finally {
      setRotatingToken(false);
    }
  }

  async function handleSignOut() {
    await fetch("/auth/signout", { method: "POST" }).catch(() => null);
    router.push("/login");
    router.refresh();
  }

  const sortedMembers = [...members].sort((a, b) => {
    if (a.role === "partner" && b.role !== "partner") return -1;
    if (b.role === "partner" && a.role !== "partner") return 1;
    return a.name.localeCompare(b.name);
  });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-serif text-[28px] tracking-tight text-ink">
          Family &amp; Rhythm
        </h1>
        <p className="mt-0.5 text-xs text-muted">
          Keep profiles, weekly cadence, discreet notifications, and Laura&apos;s
          Drop Box in sync.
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

      {/* Family Profiles */}
      <section aria-label="Family profiles" className="space-y-3">
        <h2 className="text-xs font-medium uppercase tracking-widest text-muted">
          People
        </h2>

        {sortedMembers.map((member) => {
          const isPartner = member.role === "partner";
          const age = calculateAgeYearsMonths(member.birthdate);
          const isEditing = editingMemberId === member.id;

          return (
            <article
              key={member.id}
              className={`rounded-2xl border border-hairline bg-surface p-4 shadow-sm border-l-[3px] ${
                isPartner ? "border-l-terracotta" : "border-l-sage"
              }`}
            >
              {!isEditing ? (
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {isPartner ? (
                        <Heart
                          className="h-4 w-4 text-terracotta"
                          strokeWidth={1.75}
                        />
                      ) : (
                        <Baby className="h-4 w-4 text-sage" strokeWidth={1.75} />
                      )}
                      <div>
                        <h3 className="font-serif text-lg leading-none text-ink">
                          {member.name}
                        </h3>
                        <p className="mt-1 text-[11px] text-muted">
                          {isPartner ? "Partner" : "Child"}
                          {age ? ` · ${age.label}` : ""}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => startEditingMember(member)}
                      className="rounded-lg border border-hairline px-2.5 py-1 text-xs font-medium text-muted hover:text-ink"
                    >
                      Edit
                    </button>
                  </div>

                  {fieldToText(member.likes) && (
                    <p className="text-xs leading-relaxed text-ink/90">
                      <span className="font-medium text-muted">Likes: </span>
                      {fieldToText(member.likes)}
                    </p>
                  )}

                  {fieldToText(member.stressors_or_milestones) && (
                    <p className="text-xs leading-relaxed text-ink/90">
                      <span className="font-medium text-muted">
                        {isPartner ? "Current load: " : "Current stage: "}
                      </span>
                      {fieldToText(member.stressors_or_milestones)}
                    </p>
                  )}

                  {member.notes && (
                    <p className="text-xs leading-relaxed text-muted">
                      {member.notes}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-muted mb-1">
                        Name
                      </label>
                      <input
                        type="text"
                        value={memberDraft.name}
                        onChange={(e) =>
                          setMemberDraft((d) => ({ ...d, name: e.target.value }))
                        }
                        className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink focus:border-navy focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-muted mb-1">
                        Birthdate
                      </label>
                      <input
                        type="date"
                        value={memberDraft.birthdate}
                        onChange={(e) =>
                          setMemberDraft((d) => ({
                            ...d,
                            birthdate: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink focus:border-navy focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-muted mb-1">
                      Likes &amp; favourites
                    </label>
                    <input
                      type="text"
                      value={memberDraft.likes}
                      onChange={(e) =>
                        setMemberDraft((d) => ({ ...d, likes: e.target.value }))
                      }
                      placeholder="Coffee order, flowers, books, favourite games..."
                      className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink focus:border-navy focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-muted mb-1">
                      {isPartner
                        ? "Current stressors or priorities"
                        : "Current milestones or phase"}
                    </label>
                    <input
                      type="text"
                      value={memberDraft.stressors_or_milestones}
                      onChange={(e) =>
                        setMemberDraft((d) => ({
                          ...d,
                          stressors_or_milestones: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink focus:border-navy focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-muted mb-1">
                      Notes
                    </label>
                    <textarea
                      rows={2}
                      value={memberDraft.notes}
                      onChange={(e) =>
                        setMemberDraft((d) => ({ ...d, notes: e.target.value }))
                      }
                      className="w-full resize-none rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink focus:border-navy focus:outline-none"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingMemberId(null)}
                      className="rounded-xl px-3 py-1.5 text-xs font-medium text-muted hover:text-ink"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={savingMember}
                      onClick={() => saveMember(member)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                    >
                      {savingMember && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      <span>Save</span>
                    </button>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </section>

      {/* Weekly Rhythm */}
      <section
        aria-label="Weekly rhythm"
        className="rounded-2xl border border-hairline bg-surface p-4 shadow-sm space-y-4"
      >
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-navy dark:text-amber" strokeWidth={1.75} />
          <div>
            <h2 className="font-serif text-lg leading-none text-ink">
              Weekly Rhythm
            </h2>
            <p className="mt-1 text-[11px] text-muted">
              Tap a day to cycle Office · WFH · Weekend.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {ORDERED_DAYS.map(({ dayOfWeek, short }) => {
            const row = rhythm.find((r) => r.day_of_week === dayOfWeek);
            const dayType: DayType =
              row?.day_type ??
              (dayOfWeek === 0 || dayOfWeek === 6 ? "weekend" : "office");
            const meta = DAY_TYPE_META[dayType];

            return (
              <button
                key={dayOfWeek}
                type="button"
                onClick={() => cycleDayType(dayOfWeek)}
                className="flex flex-col items-center gap-1.5 rounded-xl border border-hairline bg-canvas px-1 py-2.5 transition-colors hover:border-navy/40"
              >
                <span className="text-[11px] font-medium text-muted">
                  {short}
                </span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[9px] font-semibold ${meta.badge}`}
                >
                  {meta.label}
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-2.5 border-t border-hairline pt-3.5">
          <div>
            <label
              htmlFor="morning-time"
              className="block text-[11px] font-medium text-muted mb-1"
            >
              Morning ping
            </label>
            <input
              id="morning-time"
              type="time"
              value={morningTime}
              onChange={(e) => setMorningTime(e.target.value)}
              className="w-full rounded-xl border border-hairline bg-canvas px-2.5 py-2 text-xs text-ink focus:border-navy focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="office-time"
              className="block text-[11px] font-medium text-muted mb-1"
            >
              Office home
            </label>
            <input
              id="office-time"
              type="time"
              value={officeTime}
              onChange={(e) => setOfficeTime(e.target.value)}
              className="w-full rounded-xl border border-hairline bg-canvas px-2.5 py-2 text-xs text-ink focus:border-navy focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="wfh-time"
              className="block text-[11px] font-medium text-muted mb-1"
            >
              WFH wrap
            </label>
            <input
              id="wfh-time"
              type="time"
              value={wfhTime}
              onChange={(e) => setWfhTime(e.target.value)}
              className="w-full rounded-xl border border-hairline bg-canvas px-2.5 py-2 text-xs text-ink focus:border-navy focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <input
            type="text"
            aria-label="Timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="w-48 rounded-xl border border-hairline bg-canvas px-3 py-1.5 text-xs text-muted focus:border-navy focus:text-ink focus:outline-none"
          />

          <button
            type="button"
            disabled={savingTimes}
            onClick={saveScheduleTimes}
            className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-3.5 py-2 text-xs font-medium text-white disabled:opacity-50"
          >
            {savingTimes ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : timesSaved ? (
              <Check className="h-3.5 w-3.5" />
            ) : null}
            <span>{timesSaved ? "Saved" : "Save times"}</span>
          </button>
        </div>
      </section>

      {/* Push Notifications Panel */}
      <section
        aria-label="Push notifications"
        className="rounded-2xl border border-hairline bg-surface p-4 shadow-sm space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-navy dark:text-amber" strokeWidth={1.75} />
            <div>
              <h2 className="font-serif text-lg leading-none text-ink">
                Push Notifications
              </h2>
              <p className="mt-1 text-[11px] text-muted">
                Max 2 discreet lock-screen pings daily. Never reveals details.
              </p>
            </div>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
              pushPermission === "granted" && pushSubscribedCount > 0
                ? "bg-sage-soft text-sage"
                : "bg-surface-subtle text-muted"
            }`}
          >
            {pushPermission === "granted" && pushSubscribedCount > 0
              ? `Active (${pushSubscribedCount})`
              : pushPermission === "denied"
              ? "Blocked"
              : "Off"}
          </span>
        </div>

        {pushStatusMsg && (
          <p className="text-xs text-muted">{pushStatusMsg}</p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!pushSupported || pushBusy}
            onClick={handleEnablePush}
            className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-3.5 py-2 text-xs font-medium text-white disabled:opacity-50"
          >
            <BellRing className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Enable Push Notifications</span>
          </button>

          <button
            type="button"
            disabled={pushBusy}
            onClick={handleSendTestPush}
            className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-canvas px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-subtle disabled:opacity-50"
          >
            <span>Send Test Push</span>
          </button>
        </div>

        {!pushSupported && (
          <p className="text-[11px] text-muted">
            On iPhone, install PocketPartner to your Home Screen first to enable
            Web Push.
          </p>
        )}
      </section>

      {/* Laura's Drop Box Panel */}
      <section
        aria-label="Laura's Drop Box"
        className="rounded-2xl border border-hairline border-l-[3px] border-l-terracotta bg-surface p-4 shadow-sm space-y-3"
      >
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-terracotta" strokeWidth={1.75} />
          <div>
            <h2 className="font-serif text-lg leading-none text-ink">
              Laura&apos;s Drop Box
            </h2>
            <p className="mt-1 text-[11px] text-muted">
              Private zero-login link for hints, mental-load handoffs, or a
              quick pulse.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs font-mono text-muted break-all">
          {dropboxUrl}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyDropLink}
            className="inline-flex items-center gap-1.5 rounded-xl bg-terracotta px-3.5 py-2 text-xs font-medium text-white transition-opacity hover:opacity-95"
          >
            {copiedDrop ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Link</span>
              </>
            )}
          </button>

          <a
            href={`/drop/${dropboxToken}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-canvas px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-subtle"
          >
            <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Preview</span>
          </a>

          {!confirmRotate ? (
            <button
              type="button"
              onClick={() => setConfirmRotate(true)}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-muted hover:bg-surface-subtle hover:text-ink"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Rotate Token</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={rotatingToken}
                onClick={handleRotateToken}
                className="rounded-xl bg-amber px-3 py-2 text-xs font-medium text-ink disabled:opacity-50"
              >
                {rotatingToken ? "Rotating..." : "Confirm rotate"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmRotate(false)}
                className="rounded-xl px-2.5 py-2 text-xs text-muted hover:text-ink"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Sign Out */}
      <div className="pt-2">
        <button
          type="button"
          onClick={handleSignOut}
          className="inline-flex items-center gap-2 rounded-xl border border-hairline bg-surface px-4 py-2.5 text-xs font-medium text-muted hover:text-ink"
        >
          <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );
}
