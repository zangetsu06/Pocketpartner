import test from "node:test";
import assert from "node:assert/strict";
import { resolveCoachingGear } from "../lib/coaching-engine.ts";

const NOW = new Date("2026-12-26T08:00:00Z");

function hoursAgo(hours: number): string {
  return new Date(NOW.getTime() - hours * 60 * 60 * 1000).toISOString();
}

function daysAgo(days: number): string {
  return hoursAgo(days * 24);
}

test("defaults to chief_of_staff when no triggers are present", () => {
  const result = resolveCoachingGear({
    now: NOW,
    homeWeather: "busy",
    recentDrops: [],
    recentDebriefs: [],
    recentBriefs: [],
  });
  assert.equal(result.gear, "chief_of_staff");
  assert.equal(result.expiresAt, null);
  assert.equal(result.lowFrictionRepair, false);
});

test("triggers steady_mate when home_weather is survival", () => {
  const result = resolveCoachingGear({
    now: NOW,
    homeWeather: "survival",
    recentDrops: [],
    recentDebriefs: [],
    recentBriefs: [],
  });
  assert.equal(result.gear, "steady_mate");
  assert.ok(result.expiresAt);
});

test("triggers steady_mate on Laura pulse within 72h and expires after 72h", () => {
  const active = resolveCoachingGear({
    now: NOW,
    homeWeather: "good",
    recentDrops: [{ type: "pulse", status: "pending", created_at: hoursAgo(60) }],
    recentDebriefs: [],
    recentBriefs: [],
  });
  assert.equal(active.gear, "steady_mate");

  const expired = resolveCoachingGear({
    now: NOW,
    homeWeather: "good",
    recentDrops: [{ type: "pulse", status: "pending", created_at: hoursAgo(80) }],
    recentDebriefs: [],
    recentBriefs: [],
  });
  assert.equal(expired.gear, "chief_of_staff");
});

test("triggers steady_mate on exhausted debrief or low_sleep/sick_kids/burnout tags in last 48h", () => {
  const bySentiment = resolveCoachingGear({
    now: NOW,
    homeWeather: "busy",
    recentDrops: [],
    recentDebriefs: [
      {
        created_at: hoursAgo(12),
        entry_sentiment: "exhausted",
        fair_partner_feedback_detected: false,
        detected_pattern_tags: [],
      },
    ],
    recentBriefs: [],
  });
  assert.equal(bySentiment.gear, "steady_mate");

  const byTag = resolveCoachingGear({
    now: NOW,
    homeWeather: "busy",
    recentDrops: [],
    recentDebriefs: [
      {
        created_at: hoursAgo(36),
        entry_sentiment: "vent",
        fair_partner_feedback_detected: false,
        detected_pattern_tags: ["sick_kids"],
      },
    ],
    recentBriefs: [],
  });
  assert.equal(byTag.gear, "steady_mate");
});

test("triggers direct_coach on fair partner feedback in last 72h", () => {
  const result = resolveCoachingGear({
    now: NOW,
    homeWeather: "good",
    recentDrops: [],
    recentDebriefs: [
      {
        created_at: hoursAgo(20),
        entry_sentiment: "partner_conflict",
        fair_partner_feedback_detected: true,
        detected_pattern_tags: ["phone_distraction"],
      },
    ],
    recentBriefs: [],
  });
  assert.equal(result.gear, "direct_coach");
  assert.equal(result.lowFrictionRepair, false);
});

test("triggers direct_coach on same negative pattern tag >= 2 times in 14d", () => {
  const result = resolveCoachingGear({
    now: NOW,
    homeWeather: "good",
    recentDrops: [],
    recentDebriefs: [
      {
        created_at: daysAgo(2),
        entry_sentiment: "guilt_or_slip",
        fair_partner_feedback_detected: false,
        detected_pattern_tags: ["late_work_spillover"],
      },
      {
        created_at: daysAgo(9),
        entry_sentiment: "vent",
        fair_partner_feedback_detected: false,
        detected_pattern_tags: ["late_work_spillover"],
      },
    ],
    recentBriefs: [],
  });
  assert.equal(result.gear, "direct_coach");
});

test("triggers direct_coach on 4 consecutive non-survival briefs with zero completed cards", () => {
  const result = resolveCoachingGear({
    now: NOW,
    homeWeather: "busy",
    recentDrops: [],
    recentDebriefs: [],
    recentBriefs: [
      {
        id: "1",
        brief_date: "2026-12-25",
        home_weather: "busy",
        completed_count: 0,
        has_completed_repair_action: false,
        latest_completed_at: null,
        latest_repair_completed_at: null,
      },
      {
        id: "2",
        brief_date: "2026-12-24",
        home_weather: "good",
        completed_count: 0,
        has_completed_repair_action: false,
        latest_completed_at: null,
        latest_repair_completed_at: null,
      },
      {
        id: "3",
        brief_date: "2026-12-23",
        home_weather: "busy",
        completed_count: 0,
        has_completed_repair_action: false,
        latest_completed_at: null,
        latest_repair_completed_at: null,
      },
      {
        id: "4",
        brief_date: "2026-12-22",
        home_weather: "good",
        completed_count: 0,
        has_completed_repair_action: false,
        latest_completed_at: null,
        latest_repair_completed_at: null,
      },
    ],
  });
  assert.equal(result.gear, "direct_coach");
});

test("triggers direct_coach on pending off_my_plate drop older than 48h", () => {
  const result = resolveCoachingGear({
    now: NOW,
    homeWeather: "good",
    recentDrops: [
      { type: "off_my_plate", status: "pending", created_at: hoursAgo(54) },
    ],
    recentDebriefs: [],
    recentBriefs: [],
  });
  assert.equal(result.gear, "direct_coach");
});

test("conflict priority: steady_mate wins over standard direct_coach triggers", () => {
  const result = resolveCoachingGear({
    now: NOW,
    homeWeather: "survival",
    recentDrops: [
      { type: "off_my_plate", status: "pending", created_at: hoursAgo(60) },
    ],
    recentDebriefs: [
      {
        created_at: hoursAgo(10),
        entry_sentiment: "partner_conflict",
        fair_partner_feedback_detected: true,
        detected_pattern_tags: ["missed_handoff"],
      },
    ],
    recentBriefs: [],
  });
  assert.equal(result.gear, "steady_mate");
});

test("conflict priority: recurring fair_partner_feedback (2+ in 14d) overrides steady_mate with low-friction repair", () => {
  const result = resolveCoachingGear({
    now: NOW,
    homeWeather: "survival",
    recentDrops: [{ type: "pulse", status: "pending", created_at: hoursAgo(12) }],
    recentDebriefs: [
      {
        created_at: hoursAgo(10),
        entry_sentiment: "partner_conflict",
        fair_partner_feedback_detected: true,
        detected_pattern_tags: ["tone_when_stressed"],
      },
      {
        created_at: daysAgo(6),
        entry_sentiment: "partner_conflict",
        fair_partner_feedback_detected: true,
        detected_pattern_tags: ["tone_when_stressed"],
      },
    ],
    recentBriefs: [],
  });
  assert.equal(result.gear, "direct_coach");
  assert.equal(result.lowFrictionRepair, true);
});

test("direct_coach steps down to chief_of_staff after 1 completed repair_action", () => {
  const result = resolveCoachingGear({
    now: NOW,
    homeWeather: "busy",
    recentDrops: [],
    recentDebriefs: [
      {
        created_at: hoursAgo(30),
        entry_sentiment: "partner_conflict",
        fair_partner_feedback_detected: true,
        detected_pattern_tags: ["bedtime_handoff"],
      },
    ],
    recentBriefs: [
      {
        id: "b1",
        brief_date: "2026-12-26",
        home_weather: "busy",
        completed_count: 1,
        has_completed_repair_action: true,
        latest_completed_at: hoursAgo(2),
        latest_repair_completed_at: hoursAgo(2),
      },
    ],
  });
  assert.equal(result.gear, "chief_of_staff");
});

test("direct_coach steps down after 1 completed card across 2 consecutive briefs", () => {
  const result = resolveCoachingGear({
    now: NOW,
    homeWeather: "busy",
    recentDrops: [],
    recentDebriefs: [
      {
        created_at: daysAgo(3),
        entry_sentiment: "guilt_or_slip",
        fair_partner_feedback_detected: false,
        detected_pattern_tags: ["phone_at_dinner"],
      },
      {
        created_at: daysAgo(8),
        entry_sentiment: "guilt_or_slip",
        fair_partner_feedback_detected: false,
        detected_pattern_tags: ["phone_at_dinner"],
      },
    ],
    recentBriefs: [
      {
        id: "b1",
        brief_date: "2026-12-26",
        home_weather: "busy",
        completed_count: 1,
        has_completed_repair_action: false,
        latest_completed_at: hoursAgo(4),
        latest_repair_completed_at: null,
      },
      {
        id: "b2",
        brief_date: "2026-12-25",
        home_weather: "busy",
        completed_count: 2,
        has_completed_repair_action: false,
        latest_completed_at: daysAgo(1),
        latest_repair_completed_at: null,
      },
    ],
  });
  assert.equal(result.gear, "chief_of_staff");
});
