export type HomeWeather = "survival" | "busy" | "good";
export type CoachingGear = "chief_of_staff" | "steady_mate" | "direct_coach";
export type DayType = "office" | "wfh" | "weekend";

export type CardSlot =
  | "repair_action"
  | "for_laura"
  | "dad_moment"
  | "vault_resurface"
  | "off_her_plate";

export type CardAccent = "terracotta" | "sage" | "navy_amber";

export type TimingWindow =
  | "morning"
  | "commute_in"
  | "midday"
  | "commute_home"
  | "evening_handoff"
  | "after_bedtime"
  | "weekend_block";

export type CardStatus = "pending" | "done" | "not_today" | "swapped";

export type LauraDropType = "hint" | "off_my_plate" | "pulse";
export type LauraDropStatus = "pending" | "surfaced" | "handled" | "dismissed";

export type VaultSubject = "Laura" | "Victoria" | "Patrick" | "Family";

export type EntrySentiment =
  | "win"
  | "vent"
  | "guilt_or_slip"
  | "partner_conflict"
  | "exhausted"
  | "weekly_reflection";

export interface Profile {
  id: string;
  display_name: string | null;
  timezone: string;
  dropbox_token: string;
  home_weather: HomeWeather;
  weather_updated_at: string | null;
  active_gear: CoachingGear;
  gear_reason: string | null;
  gear_expires_at: string | null;
  morning_push_time: string;
  office_transition_time: string;
  wfh_transition_time: string;
}

export interface FamilyMember {
  id: string;
  user_id: string;
  role: string;
  name: string;
  birthdate: string | null;
  likes: string | string[] | null;
  stressors_or_milestones: string | string[] | null;
  notes: string | null;
}

export interface WeeklyRhythmRow {
  id: string;
  user_id: string;
  day_of_week: number; // 0 = Sun ... 6 = Sat
  day_type: DayType;
}

export interface VaultItem {
  id: string;
  user_id: string;
  subject: string;
  note: string;
  tags: string[];
  source: string;
  resurface_after: string | null;
  last_surfaced_at: string | null;
  status: string;
  created_at: string;
}

export interface LauraDrop {
  id: string;
  user_id: string;
  type: LauraDropType;
  content: string;
  status: string;
  created_at: string;
}

export interface PriorityBanner {
  label: string;
  message: string;
}

export interface BriefHeader {
  greeting: string;
  tone_summary: string;
  priority_banner: PriorityBanner | null;
}

export interface TwoMinRead {
  topic_tag: string;
  headline: string;
  hook: string;
  body_paragraphs: string[];
  one_tiny_try: string;
}

export interface PushNotificationsPayload {
  morning_ping: {
    title: string;
    body: string;
  };
  transition_ping: {
    title: string;
    body: string;
    recommended_time_24h: string;
  };
}

export interface DailyBrief {
  id: string;
  user_id: string;
  brief_date: string;
  day_type: DayType;
  home_weather: HomeWeather;
  active_gear: CoachingGear;
  gear_reason: string | null;
  brief_header: BriefHeader;
  two_min_read: TwoMinRead;
  push_notifications: PushNotificationsPayload;
  morning_push_sent_at: string | null;
  transition_push_sent_at: string | null;
}

export interface BriefCard {
  id: string;
  brief_id: string;
  user_id: string;
  position: number;
  slot: CardSlot;
  accent: CardAccent;
  headline: string;
  action: string;
  why_it_lands: string;
  timing_window: TimingWindow;
  optional_script: string | null;
  gesture_key: string;
  source_ref_id: string | null;
  status: CardStatus;
  completed_at: string | null;
}

export interface GearRecommendation {
  action: "keep_current" | "shift";
  target_gear: CoachingGear;
  duration_hours: number;
  reason: string;
}

export interface SuggestedRepair {
  headline: string;
  action: string;
  gesture_key: string;
}

export interface DebriefEntry {
  id: string;
  user_id: string;
  user_message: string;
  coach_reply: string;
  entry_sentiment: EntrySentiment;
  fair_partner_feedback_detected: boolean;
  detected_pattern_tags: string[];
  gear_recommendation: GearRecommendation | null;
  suggested_repair: SuggestedRepair | null;
  repair_consumed: boolean;
  created_at: string;
}

export interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
}
