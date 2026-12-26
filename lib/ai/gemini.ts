import { GoogleGenAI } from "@google/genai";
import {
  CARD_SWAP_INSTRUCTION,
  DEBRIEF_COACH_INSTRUCTION,
  MORNING_BRIEF_INSTRUCTION,
  VAULT_CAPTURE_INSTRUCTION,
} from "./prompts";
import {
  BRIEF_CARD_JSON_SCHEMA,
  DEBRIEF_JSON_SCHEMA,
  MORNING_BRIEF_JSON_SCHEMA,
  VAULT_CAPTURE_JSON_SCHEMA,
} from "./schemas";
import type {
  BriefHeader,
  CardAccent,
  CardSlot,
  EntrySentiment,
  GearRecommendation,
  PushNotificationsPayload,
  SuggestedRepair,
  TimingWindow,
  TwoMinRead,
  VaultSubject,
} from "@/types/database";

const DEFAULT_COACH_MODEL = "gemini-helium";
const DEFAULT_FAST_MODEL = "gemini-3.5-flash-lite";

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY environment variable.");
  }
  return new GoogleGenAI({ apiKey });
}

export function getCoachModel(): string {
  return process.env.GEMINI_COACH_MODEL?.trim() || DEFAULT_COACH_MODEL;
}

export function getFastModel(): string {
  return process.env.GEMINI_FAST_MODEL?.trim() || DEFAULT_FAST_MODEL;
}

type ThinkingLevel = "minimal" | "low" | "medium" | "high";

async function runStructuredJson<T>(params: {
  model: string;
  thinkingLevel: ThinkingLevel;
  systemInstruction: string;
  input: string;
  schema: Record<string, unknown>;
}): Promise<T> {
  const ai = getGeminiClient();

  const interaction = await ai.interactions.create({
    model: params.model,
    input: params.input,
    system_instruction: params.systemInstruction,
    store: false,
    generation_config: {
      thinking_level: params.thinkingLevel,
    },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: params.schema,
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error("Gemini returned an empty structured response.");
  }

  try {
    return JSON.parse(text) as T;
  } catch (err) {
    throw new Error(
      `Failed to parse Gemini JSON output: ${
        err instanceof Error ? err.message : "Invalid JSON"
      }`
    );
  }
}

export interface GeneratedBriefCard {
  slot: CardSlot;
  accent: CardAccent;
  headline: string;
  action: string;
  why_it_lands: string;
  timing_window: TimingWindow;
  optional_script: string | null;
  gesture_key: string;
  source_ref_id: string | null;
}

export interface MorningBriefOutput {
  brief_header: BriefHeader;
  cards: GeneratedBriefCard[];
  two_min_read: TwoMinRead;
  push_notifications: PushNotificationsPayload;
}

export interface DebriefOutput {
  coach_reply: string;
  entry_sentiment: EntrySentiment;
  fair_partner_feedback_detected: boolean;
  detected_pattern_tags: string[];
  gear_recommendation: GearRecommendation;
  suggested_repair_for_next_brief: SuggestedRepair | null;
  extracted_vault_items: Array<{
    subject: VaultSubject;
    note: string;
    tags: string[];
  }>;
}

export interface VaultCaptureOutput {
  subject: VaultSubject;
  cleaned_note: string;
  tags: string[];
  resurface_after_days: number;
}

function clampString(value: string, maxLen: number): string {
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trimEnd()}…`;
}

function sanitizeDiscreetPushes(
  pushes: PushNotificationsPayload,
  fallbackTransitionTime: string
): PushNotificationsPayload {
  const timeMatch = /^\d{2}:\d{2}/.exec(
    pushes.transition_ping.recommended_time_24h?.trim() ?? ""
  );
  return {
    morning_ping: {
      title: clampString(pushes.morning_ping.title || "Morning brief ready", 39),
      body: clampString(
        pushes.morning_ping.body || "Two minutes to set the tone for today.",
        94
      ),
    },
    transition_ping: {
      title: clampString(
        pushes.transition_ping.title || "Evening reset",
        39
      ),
      body: clampString(
        pushes.transition_ping.body || "Take a breath before walking in the door.",
        94
      ),
      recommended_time_24h: timeMatch ? timeMatch[0] : fallbackTransitionTime,
    },
  };
}

export async function generateMorningBrief(
  contextPayload: Record<string, unknown>,
  fallbackTransitionTime: string
): Promise<MorningBriefOutput> {
  const output = await runStructuredJson<MorningBriefOutput>({
    model: getCoachModel(),
    thinkingLevel: "low",
    systemInstruction: MORNING_BRIEF_INSTRUCTION,
    input: JSON.stringify(contextPayload, null, 2),
    schema: MORNING_BRIEF_JSON_SCHEMA,
  });

  const isSurvival = contextPayload.home_weather === "survival";
  const maxCards = isSurvival ? 2 : 3;
  const trimmedCards = (output.cards ?? []).slice(0, maxCards).map((c) => ({
    ...c,
    optional_script: c.optional_script ?? null,
    source_ref_id: c.source_ref_id ?? null,
    gesture_key: (c.gesture_key || "daily_move")
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_")
      .replace(/^_|_$/g, ""),
  }));

  return {
    ...output,
    cards: trimmedCards,
    push_notifications: sanitizeDiscreetPushes(
      output.push_notifications,
      fallbackTransitionTime
    ),
  };
}

export async function generateDebriefReply(
  contextPayload: Record<string, unknown>
): Promise<DebriefOutput> {
  return await runStructuredJson<DebriefOutput>({
    model: getCoachModel(),
    thinkingLevel: "medium",
    systemInstruction: DEBRIEF_COACH_INSTRUCTION,
    input: JSON.stringify(contextPayload, null, 2),
    schema: DEBRIEF_JSON_SCHEMA,
  });
}

export async function generateCardSwap(
  contextPayload: Record<string, unknown>
): Promise<GeneratedBriefCard> {
  const card = await runStructuredJson<GeneratedBriefCard>({
    model: getFastModel(),
    thinkingLevel: "minimal",
    systemInstruction: CARD_SWAP_INSTRUCTION,
    input: JSON.stringify(contextPayload, null, 2),
    schema: BRIEF_CARD_JSON_SCHEMA,
  });

  return {
    ...card,
    optional_script: card.optional_script ?? null,
    source_ref_id: card.source_ref_id ?? null,
    gesture_key: (card.gesture_key || "swapped_move")
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_")
      .replace(/^_|_$/g, ""),
  };
}

export async function classifyVaultCapture(
  rawText: string
): Promise<VaultCaptureOutput> {
  const result = await runStructuredJson<VaultCaptureOutput>({
    model: getFastModel(),
    thinkingLevel: "minimal",
    systemInstruction: VAULT_CAPTURE_INSTRUCTION,
    input: rawText,
    schema: VAULT_CAPTURE_JSON_SCHEMA,
  });

  return {
    subject: result.subject,
    cleaned_note: result.cleaned_note?.trim() || rawText.trim(),
    tags: (result.tags ?? [])
      .map((t) => t.trim().toLowerCase().replace(/\s+/g, "_"))
      .filter(Boolean)
      .slice(0, 4),
    resurface_after_days: Math.max(
      0,
      Math.min(90, Math.round(result.resurface_after_days ?? 7))
    ),
  };
}
