import test from "node:test";
import assert from "node:assert/strict";
import {
  BRIEF_CARD_JSON_SCHEMA,
  DEBRIEF_JSON_SCHEMA,
  MORNING_BRIEF_JSON_SCHEMA,
  VAULT_CAPTURE_JSON_SCHEMA,
} from "../lib/ai/schemas.ts";
import {
  getLocalDateString,
  getLocalDayOfWeek,
  parseTimeToMinutes,
  normalizeTimeForInput,
} from "../lib/dates.ts";

test("Gemini JSON schemas include all required top-level fields", () => {
  assert.deepEqual(MORNING_BRIEF_JSON_SCHEMA.required, [
    "brief_header",
    "cards",
    "two_min_read",
    "push_notifications",
  ]);
  assert.deepEqual(DEBRIEF_JSON_SCHEMA.required, [
    "coach_reply",
    "entry_sentiment",
    "fair_partner_feedback_detected",
    "detected_pattern_tags",
    "gear_recommendation",
    "suggested_repair_for_next_brief",
    "extracted_vault_items",
  ]);
  assert.ok(Array.isArray(BRIEF_CARD_JSON_SCHEMA.required));
  assert.deepEqual(VAULT_CAPTURE_JSON_SCHEMA.required, [
    "subject",
    "cleaned_note",
    "tags",
    "resurface_after_days",
  ]);
});

test("date and time helpers work accurately for Australia/Melbourne", () => {
  // 2026-12-25T20:00:00Z is 2026-12-26 07:00 AEDT (Saturday) in Australia/Melbourne
  const utcEvening = new Date("2026-12-25T20:00:00Z");
  assert.equal(
    getLocalDateString(utcEvening, "Australia/Melbourne"),
    "2026-12-26"
  );
  assert.equal(getLocalDayOfWeek(utcEvening, "Australia/Melbourne"), 6);

  assert.equal(parseTimeToMinutes("06:45"), 405);
  assert.equal(parseTimeToMinutes("17:15:00"), 1035);
  assert.equal(parseTimeToMinutes("25:00"), null);
  assert.equal(normalizeTimeForInput("06:45:00", "07:00"), "06:45");
});
