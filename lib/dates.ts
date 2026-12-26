export const DEFAULT_TIMEZONE = "Australia/Melbourne";

/**
 * Returns YYYY-MM-DD in the given IANA timezone.
 */
export function getLocalDateString(
  date: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date);
}

/**
 * Returns 0 (Sun) through 6 (Sat) in the given IANA timezone.
 */
export function getLocalDayOfWeek(
  date: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): number {
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
  }).format(date);
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return map[weekday] ?? date.getDay();
}

/**
 * Returns current local minutes since midnight (0..1439) in the given IANA timezone.
 */
export function getLocalMinutesOfDay(
  date: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const hourPart = parts.find((p) => p.type === "hour")?.value ?? "0";
  const minutePart = parts.find((p) => p.type === "minute")?.value ?? "0";
  const hours = Number.parseInt(hourPart, 10) % 24;
  const minutes = Number.parseInt(minutePart, 10);
  return hours * 60 + minutes;
}

/**
 * Parses "HH:MM" or "HH:MM:SS" into minutes since midnight. Returns null if invalid.
 */
export function parseTimeToMinutes(timeStr: string | null | undefined): number | null {
  if (!timeStr) return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(timeStr.trim());
  if (!match) return null;
  const h = Number.parseInt(match[1], 10);
  const m = Number.parseInt(match[2], 10);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

/**
 * Formats a human-readable header date like "Saturday, 26 December".
 */
export function formatEditorialDate(
  date: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): string {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
}

/**
 * Auto-calculates age in years and months from an ISO date string (YYYY-MM-DD).
 * Returns null if birthdate is missing or invalid.
 */
export function calculateAgeYearsMonths(
  birthdate: string | null | undefined,
  referenceDate: Date = new Date()
): { years: number; months: number; label: string } | null {
  if (!birthdate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(birthdate.trim());
  if (!match) return null;

  const birthYear = Number.parseInt(match[1], 10);
  const birthMonth = Number.parseInt(match[2], 10);
  const birthDay = Number.parseInt(match[3], 10);

  const refYear = referenceDate.getUTCFullYear();
  const refMonth = referenceDate.getUTCMonth() + 1;
  const refDay = referenceDate.getUTCDate();

  let totalMonths = (refYear - birthYear) * 12 + (refMonth - birthMonth);
  if (refDay < birthDay) {
    totalMonths -= 1;
  }

  if (totalMonths < 0) return null;

  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;

  let label: string;
  if (years === 0) {
    label = `${months} ${months === 1 ? "month" : "months"}`;
  } else if (months === 0) {
    label = `${years} ${years === 1 ? "year" : "years"}`;
  } else {
    label = `${years}y ${months}m`;
  }

  return { years, months, label };
}

/**
 * Formats a calm relative age string (e.g., "Today", "Yesterday", "4d ago", "3w ago").
 */
export function formatRelativeAge(
  isoString: string,
  now: Date = new Date()
): string {
  const then = new Date(isoString);
  const diffMs = Math.max(0, now.getTime() - then.getTime());
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffHours / 24);

  if (diffHours < 1) return "Just now";
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 14) return `${diffDays}d ago`;
  const weeks = Math.floor(diffDays / 7);
  if (weeks < 8) return `${weeks}w ago`;
  const months = Math.floor(diffDays / 30);
  return `${months}mo ago`;
}

/**
 * Normalizes Postgres time column ("06:45:00" or "06:45") to "HH:MM" for <input type="time">.
 */
export function normalizeTimeForInput(timeStr: string | null | undefined, fallback: string): string {
  if (!timeStr) return fallback;
  const match = /^(\d{2}:\d{2})/.exec(timeStr.trim());
  return match ? match[1] : fallback;
}
