export const BRIEF_CARD_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  required: [
    "slot",
    "accent",
    "headline",
    "action",
    "why_it_lands",
    "timing_window",
    "gesture_key",
  ],
  properties: {
    slot: {
      type: "string",
      enum: [
        "repair_action",
        "for_laura",
        "dad_moment",
        "vault_resurface",
        "off_her_plate",
      ],
    },
    accent: {
      type: "string",
      enum: ["terracotta", "sage", "navy_amber"],
    },
    headline: { type: "string" },
    action: { type: "string" },
    why_it_lands: { type: "string" },
    timing_window: {
      type: "string",
      enum: [
        "morning",
        "commute_in",
        "midday",
        "commute_home",
        "evening_handoff",
        "after_bedtime",
        "weekend_block",
      ],
    },
    optional_script: { type: ["string", "null"] },
    gesture_key: { type: "string" },
    source_ref_id: { type: ["string", "null"] },
  },
};

export const MORNING_BRIEF_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  required: ["brief_header", "cards", "two_min_read", "push_notifications"],
  properties: {
    brief_header: {
      type: "object",
      required: ["greeting", "tone_summary", "priority_banner"],
      properties: {
        greeting: { type: "string" },
        tone_summary: { type: "string" },
        priority_banner: {
          type: ["object", "null"],
          required: ["label", "message"],
          properties: {
            label: { type: "string" },
            message: { type: "string" },
          },
        },
      },
    },
    cards: {
      type: "array",
      minItems: 2,
      maxItems: 4,
      items: BRIEF_CARD_JSON_SCHEMA,
    },
    two_min_read: {
      type: "object",
      required: [
        "topic_tag",
        "headline",
        "hook",
        "body_paragraphs",
        "one_tiny_try",
      ],
      properties: {
        topic_tag: { type: "string" },
        headline: { type: "string" },
        hook: { type: "string" },
        body_paragraphs: {
          type: "array",
          minItems: 2,
          maxItems: 4,
          items: { type: "string" },
        },
        one_tiny_try: { type: "string" },
      },
    },
    push_notifications: {
      type: "object",
      required: ["morning_ping", "transition_ping"],
      properties: {
        morning_ping: {
          type: "object",
          required: ["title", "body"],
          properties: {
            title: { type: "string" },
            body: { type: "string" },
          },
        },
        transition_ping: {
          type: "object",
          required: ["title", "body", "recommended_time_24h"],
          properties: {
            title: { type: "string" },
            body: { type: "string" },
            recommended_time_24h: { type: "string" },
          },
        },
      },
    },
  },
};

export const DEBRIEF_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  required: [
    "coach_reply",
    "entry_sentiment",
    "fair_partner_feedback_detected",
    "detected_pattern_tags",
    "gear_recommendation",
    "suggested_repair_for_next_brief",
    "extracted_vault_items",
  ],
  properties: {
    coach_reply: { type: "string" },
    entry_sentiment: {
      type: "string",
      enum: [
        "win",
        "vent",
        "guilt_or_slip",
        "partner_conflict",
        "exhausted",
        "weekly_reflection",
      ],
    },
    fair_partner_feedback_detected: { type: "boolean" },
    detected_pattern_tags: {
      type: "array",
      items: { type: "string" },
    },
    gear_recommendation: {
      type: "object",
      required: ["action", "target_gear", "duration_hours", "reason"],
      properties: {
        action: { type: "string", enum: ["keep_current", "shift"] },
        target_gear: {
          type: "string",
          enum: ["chief_of_staff", "steady_mate", "direct_coach"],
        },
        duration_hours: { type: "integer" },
        reason: { type: "string" },
      },
    },
    suggested_repair_for_next_brief: {
      type: ["object", "null"],
      required: ["headline", "action", "gesture_key"],
      properties: {
        headline: { type: "string" },
        action: { type: "string" },
        gesture_key: { type: "string" },
      },
    },
    extracted_vault_items: {
      type: "array",
      items: {
        type: "object",
        required: ["subject", "note", "tags"],
        properties: {
          subject: {
            type: "string",
            enum: ["Laura", "Victoria", "Patrick", "Family"],
          },
          note: { type: "string" },
          tags: {
            type: "array",
            items: { type: "string" },
          },
        },
      },
    },
  },
};

export const VAULT_CAPTURE_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  required: ["subject", "cleaned_note", "tags", "resurface_after_days"],
  properties: {
    subject: {
      type: "string",
      enum: ["Laura", "Victoria", "Patrick", "Family"],
    },
    cleaned_note: { type: "string" },
    tags: {
      type: "array",
      items: { type: "string" },
    },
    resurface_after_days: {
      type: "integer",
      minimum: 0,
      maximum: 90,
    },
  },
};
