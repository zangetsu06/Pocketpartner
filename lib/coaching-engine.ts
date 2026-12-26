import type { CoachingGear, HomeWeather } from "@/types/database";

export interface CoachingBriefSummary {
  id: string;
  brief_date: string;
  home_weather: HomeWeather;
  completed_count: number;
  has_completed_repair_action: boolean;
  latest_completed_at: string | null;
  latest_repair_completed_at: string | null;
}

export interface CoachingDebriefSummary {
  created_at: string;
  entry_sentiment: string;
  fair_partner_feedback_detected: boolean;
  detected_pattern_tags: string[];
}

export interface CoachingDropSummary {
  type: "hint" | "off_my_plate" | "pulse";
  status: string;
  created_at: string;
}

export interface CoachingStateInput {
  now?: Date;
  homeWeather: HomeWeather;
  currentGear?: CoachingGear;
  currentGearReason?: string | null;
  currentGearExpiresAt?: string | null;
  recentDrops: CoachingDropSummary[];
  recentDebriefs: CoachingDebriefSummary[];
  /** Ordered newest-first (most recent brief at index 0). */
  recentBriefs: CoachingBriefSummary[];
}

export interface CoachingGearResolution {
  gear: CoachingGear;
  reason: string;
  expiresAt: string | null;
  lowFrictionRepair: boolean;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const EXHAUSTION_TAGS = new Set(["low_sleep", "sick_kids", "burnout"]);
const NON_NEGATIVE_PATTERN_TAGS = new Set([
  "low_sleep",
  "sick_kids",
  "burnout",
  "win",
  "gratitude",
  "repair",
]);

function msSince(iso: string, nowMs: number): number {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return Number.POSITIVE_INFINITY;
  return nowMs - ts;
}

/**
 * Deterministically computes the active Coaching Gear from Postgres state.
 *
 * Priority rules:
 * 1. steady_mate triggers:
 *    - homeWeather === 'survival'
 *    - laura_drops pulse in last 72h
 *    - debrief entry in last 48h with entry_sentiment === 'exhausted' OR tags intersecting ['low_sleep', 'sick_kids', 'burnout']
 *    Auto-expires after 48h unless renewed.
 * 2. direct_coach triggers:
 *    - fair_partner_feedback_detected === true in last 72h
 *    - same negative pattern tag >= 2 times in 14d
 *    - zero completed brief_cards across 4 consecutive generated briefs (where home_weather !== 'survival')
 *    - pending off_my_plate drop older than 48h
 *    Steps down to chief_of_staff after 1 completed repair_action or >= 1 completed card across 2 consecutive briefs.
 * 3. Conflict priority:
 *    - If both trigger, steady_mate wins — UNLESS direct_coach is triggered by
 *      recurring fair_partner_feedback_detected (2+ times in 14d), in which case
 *      direct_coach wins with a low-friction repair.
 * 4. Default: chief_of_staff.
 */
export function resolveCoachingGear(
  state: CoachingStateInput
): CoachingGearResolution {
  const now = state.now ?? new Date();
  const nowMs = now.getTime();
  const expiresIn48h = new Date(nowMs + 48 * HOUR_MS).toISOString();

  // --- 1. Evaluate steady_mate triggers ---
  const steadyReasons: string[] = [];

  if (state.homeWeather === "survival") {
    steadyReasons.push("Home Weather is set to Survival");
  }

  const recentPulse = state.recentDrops.find(
    (d) => d.type === "pulse" && msSince(d.created_at, nowMs) <= 72 * HOUR_MS
  );
  if (recentPulse) {
    steadyReasons.push("Laura sent a Quick Pulse within the last 72 hours");
  }

  const recentExhaustedDebrief = state.recentDebriefs.find((entry) => {
    if (msSince(entry.created_at, nowMs) > 48 * HOUR_MS) return false;
    if (entry.entry_sentiment === "exhausted") return true;
    return (entry.detected_pattern_tags ?? []).some((tag) =>
      EXHAUSTION_TAGS.has(tag.toLowerCase())
    );
  });
  if (recentExhaustedDebrief) {
    steadyReasons.push("Recent debrief flagged exhaustion or low sleep");
  }

  const steadyTriggered = steadyReasons.length > 0;

  // --- 2. Evaluate direct_coach triggers ---
  const directReasons: string[] = [];
  let latestDirectTriggerMs = 0;

  const fairFeedbackLast14d = state.recentDebriefs.filter(
    (entry) =>
      entry.fair_partner_feedback_detected &&
      msSince(entry.created_at, nowMs) <= 14 * DAY_MS
  );
  const recurringFairFeedback = fairFeedbackLast14d.length >= 2;

  const fairFeedbackLast72h = fairFeedbackLast14d.filter(
    (entry) => msSince(entry.created_at, nowMs) <= 72 * HOUR_MS
  );

  if (recurringFairFeedback) {
    directReasons.push(
      `Recurring fair partner feedback (${fairFeedbackLast14d.length}x in 14 days)`
    );
    const maxTs = Math.max(
      ...fairFeedbackLast14d.map((e) => Date.parse(e.created_at) || 0)
    );
    latestDirectTriggerMs = Math.max(latestDirectTriggerMs, maxTs);
  } else if (fairFeedbackLast72h.length > 0) {
    directReasons.push("Laura raised fair feedback in the last 72 hours");
    const maxTs = Math.max(
      ...fairFeedbackLast72h.map((e) => Date.parse(e.created_at) || 0)
    );
    latestDirectTriggerMs = Math.max(latestDirectTriggerMs, maxTs);
  }

  // Negative pattern tag >= 2 times in 14d
  const tagCounts = new Map<string, { count: number; latestMs: number }>();
  for (const entry of state.recentDebriefs) {
    if (msSince(entry.created_at, nowMs) > 14 * DAY_MS) continue;
    const entryMs = Date.parse(entry.created_at) || 0;
    const uniqueInEntry = new Set(
      (entry.detected_pattern_tags ?? [])
        .map((t) => t.trim().toLowerCase())
        .filter((t) => t.length > 0 && !NON_NEGATIVE_PATTERN_TAGS.has(t))
    );
    for (const tag of uniqueInEntry) {
      const prev = tagCounts.get(tag) ?? { count: 0, latestMs: 0 };
      tagCounts.set(tag, {
        count: prev.count + 1,
        latestMs: Math.max(prev.latestMs, entryMs),
      });
    }
  }
  const repeatedTags = Array.from(tagCounts.entries()).filter(
    ([, info]) => info.count >= 2
  );
  if (repeatedTags.length > 0) {
    const [topTag, info] = repeatedTags.sort((a, b) => b[1].count - a[1].count)[0];
    directReasons.push(`Recurring pattern "${topTag}" (${info.count}x in 14 days)`);
    latestDirectTriggerMs = Math.max(latestDirectTriggerMs, info.latestMs);
  }

  // Zero completed brief_cards across 4 consecutive generated non-survival briefs
  const nonSurvivalBriefs = state.recentBriefs.filter(
    (b) => b.home_weather !== "survival"
  );
  const fourEmptyBriefs =
    nonSurvivalBriefs.length >= 4 &&
    nonSurvivalBriefs.slice(0, 4).every((b) => b.completed_count === 0);
  if (fourEmptyBriefs) {
    directReasons.push("No brief cards completed across 4 consecutive days");
  }

  // Pending off_my_plate drop older than 48h
  const staleOffPlate = state.recentDrops.find(
    (d) =>
      d.type === "off_my_plate" &&
      d.status === "pending" &&
      msSince(d.created_at, nowMs) > 48 * HOUR_MS
  );
  if (staleOffPlate) {
    directReasons.push("A handoff from Laura has been waiting over 48 hours");
    const ts = Date.parse(staleOffPlate.created_at) || 0;
    latestDirectTriggerMs = Math.max(latestDirectTriggerMs, ts + 48 * HOUR_MS);
  }

  // Step-down check for direct_coach:
  // Steps down to chief_of_staff after 1 completed repair_action OR >= 1 completed card across 2 consecutive briefs
  // (provided the step-down occurred after the triggering event and no stale pending handoff remains).
  let directSteppedDown = false;
  if (directReasons.length > 0 && !staleOffPlate) {
    const repairCompletedAfterTrigger = state.recentBriefs.some((b) => {
      if (!b.has_completed_repair_action || !b.latest_repair_completed_at) {
        return false;
      }
      const repairMs = Date.parse(b.latest_repair_completed_at) || 0;
      return repairMs >= latestDirectTriggerMs;
    });

    const twoConsecutiveCompletedBriefs =
      state.recentBriefs.length >= 2 &&
      state.recentBriefs[0].completed_count >= 1 &&
      state.recentBriefs[1].completed_count >= 1 &&
      (() => {
        const latestDoneMs = state.recentBriefs[0].latest_completed_at
          ? Date.parse(state.recentBriefs[0].latest_completed_at) || 0
          : nowMs;
        return latestDoneMs >= latestDirectTriggerMs;
      })();

    if (repairCompletedAfterTrigger || twoConsecutiveCompletedBriefs) {
      directSteppedDown = true;
    }
  }

  const directTriggered = directReasons.length > 0 && !directSteppedDown;

  // --- 3. Conflict Priority ---
  if (steadyTriggered && directTriggered) {
    if (recurringFairFeedback) {
      return {
        gear: "direct_coach",
        reason: `${directReasons[0]} — keeping it low-friction while energy is tight.`,
        expiresAt: expiresIn48h,
        lowFrictionRepair: true,
      };
    }

    return {
      gear: "steady_mate",
      reason: steadyReasons[0],
      expiresAt: expiresIn48h,
      lowFrictionRepair: false,
    };
  }

  if (steadyTriggered) {
    return {
      gear: "steady_mate",
      reason: steadyReasons[0],
      expiresAt: expiresIn48h,
      lowFrictionRepair: false,
    };
  }

  if (directTriggered) {
    return {
      gear: "direct_coach",
      reason: directReasons[0],
      expiresAt: expiresIn48h,
      lowFrictionRepair: false,
    };
  }

  // --- 4. Respect unexpired manual/explicit steady_mate if still active ---
  if (
    state.currentGear === "steady_mate" &&
    state.currentGearExpiresAt &&
    Date.parse(state.currentGearExpiresAt) > nowMs
  ) {
    return {
      gear: "steady_mate",
      reason:
        state.currentGearReason ||
        "Keeping things light until the current steady window passes.",
      expiresAt: state.currentGearExpiresAt,
      lowFrictionRepair: false,
    };
  }

  return {
    gear: "chief_of_staff",
    reason: "Steady baseline — proactive, practical day-to-day rhythm.",
    expiresAt: null,
    lowFrictionRepair: false,
  };
}
