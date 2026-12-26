export interface CooldownCardSample {
  gesture_key: string;
  status: string;
  completed_at: string | null;
  created_at?: string | null;
  brief_date?: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export const GESTURE_COOLDOWN_DAYS: Record<string, number> = {
  flowers: 28,
  date_booking: 14,
  massage_or_care: 10,
  specific_play_activity: 10,
  appreciation_text: 4,
};

export const DEFAULT_COOLDOWN_DAYS = 7;
export const DOUBLE_DISMISS_COOLDOWN_DAYS = 14;

function resolveCardTimestamp(card: CooldownCardSample): number | null {
  if (card.completed_at) {
    const ts = Date.parse(card.completed_at);
    if (!Number.isNaN(ts)) return ts;
  }
  if (card.created_at) {
    const ts = Date.parse(card.created_at);
    if (!Number.isNaN(ts)) return ts;
  }
  if (card.brief_date) {
    const ts = Date.parse(`${card.brief_date}T12:00:00Z`);
    if (!Number.isNaN(ts)) return ts;
  }
  return null;
}

/**
 * Computes gesture_key values that are still on cooldown based on the last 30 days
 * of brief_cards with status IN ('done', 'not_today').
 *
 * Rules:
 * - flowers: 28 days
 * - date_booking: 14 days
 * - massage_or_care: 10 days
 * - specific_play_activity: 10 days
 * - appreciation_text: 4 days
 * - default: 7 days (14 days if marked 'not_today' twice within 30 days)
 */
export function computeBlockedGestureKeys(
  cards: CooldownCardSample[],
  now: Date = new Date()
): string[] {
  const nowMs = now.getTime();
  const windowStartMs = nowMs - 30 * DAY_MS;

  const stats = new Map<
    string,
    { latestMs: number; notTodayCount: number }
  >();

  for (const card of cards) {
    if (card.status !== "done" && card.status !== "not_today") continue;
    const key = card.gesture_key?.trim().toLowerCase();
    if (!key) continue;

    const ts = resolveCardTimestamp(card);
    if (ts === null || ts < windowStartMs || ts > nowMs + DAY_MS) continue;

    const prev = stats.get(key) ?? { latestMs: 0, notTodayCount: 0 };
    stats.set(key, {
      latestMs: Math.max(prev.latestMs, ts),
      notTodayCount:
        prev.notTodayCount + (card.status === "not_today" ? 1 : 0),
    });
  }

  const blocked: string[] = [];

  for (const [key, info] of stats.entries()) {
    const baseCooldown = GESTURE_COOLDOWN_DAYS[key] ?? DEFAULT_COOLDOWN_DAYS;
    const effectiveCooldownDays =
      info.notTodayCount >= 2
        ? Math.max(baseCooldown, DOUBLE_DISMISS_COOLDOWN_DAYS)
        : baseCooldown;

    const ageDays = (nowMs - info.latestMs) / DAY_MS;
    if (ageDays < effectiveCooldownDays) {
      blocked.push(key);
    }
  }

  return blocked.sort();
}
