import test from "node:test";
import assert from "node:assert/strict";
import { computeBlockedGestureKeys } from "../lib/cooldowns.ts";
import { calculateAgeYearsMonths } from "../lib/dates.ts";

const NOW = new Date("2026-12-26T08:00:00Z");

function daysAgo(days: number): string {
  return new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
}

test("blocks gesture keys according to their specific cooldown durations", () => {
  const blocked = computeBlockedGestureKeys(
    [
      { gesture_key: "flowers", status: "done", completed_at: daysAgo(20) },
      { gesture_key: "date_booking", status: "done", completed_at: daysAgo(15) },
      { gesture_key: "massage_or_care", status: "done", completed_at: daysAgo(9) },
      {
        gesture_key: "specific_play_activity",
        status: "done",
        completed_at: daysAgo(11),
      },
      {
        gesture_key: "appreciation_text",
        status: "done",
        completed_at: daysAgo(3),
      },
      {
        gesture_key: "coffee_run",
        status: "done",
        completed_at: daysAgo(6),
      },
      {
        gesture_key: "pending_example",
        status: "pending",
        completed_at: daysAgo(1),
      },
    ],
    NOW
  );

  assert.deepEqual(blocked, [
    "appreciation_text",
    "coffee_run",
    "flowers",
    "massage_or_care",
  ]);
});

test("extends default cooldown from 7 to 14 days when marked not_today twice", () => {
  const blocked = computeBlockedGestureKeys(
    [
      { gesture_key: "morning_tea", status: "not_today", completed_at: daysAgo(10) },
      { gesture_key: "morning_tea", status: "not_today", completed_at: daysAgo(18) },
      { gesture_key: "single_dismiss", status: "not_today", completed_at: daysAgo(10) },
    ],
    NOW
  );

  assert.deepEqual(blocked, ["morning_tea"]);
});

test("calculateAgeYearsMonths calculates years and months accurately", () => {
  const ref = new Date("2026-12-26T00:00:00Z");
  assert.deepEqual(calculateAgeYearsMonths("2023-06-15", ref), {
    years: 3,
    months: 6,
    label: "3y 6m",
  });
  assert.deepEqual(calculateAgeYearsMonths("2026-04-01", ref), {
    years: 0,
    months: 8,
    label: "8 months",
  });
  assert.deepEqual(calculateAgeYearsMonths("2024-12-26", ref), {
    years: 2,
    months: 0,
    label: "2 years",
  });
});
