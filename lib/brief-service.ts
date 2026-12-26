import type { SupabaseClient } from "@supabase/supabase-js";
import {
  resolveCoachingGear,
  type CoachingBriefSummary,
} from "@/lib/coaching-engine";
import { computeBlockedGestureKeys } from "@/lib/cooldowns";
import {
  calculateAgeYearsMonths,
  DEFAULT_TIMEZONE,
  getLocalDateString,
  getLocalDayOfWeek,
  normalizeTimeForInput,
} from "@/lib/dates";
import { generateMorningBrief } from "@/lib/ai/gemini";
import type {
  BriefCard,
  DailyBrief,
  DayType,
  DebriefEntry,
  FamilyMember,
  HomeWeather,
  LauraDrop,
  Profile,
  VaultItem,
  WeeklyRhythmRow,
} from "@/types/database";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface GenerateBriefResult {
  brief: DailyBrief;
  cards: BriefCard[];
  created: boolean;
}

/**
 * Generates (or returns existing, unless forceRegenerate = true) today's Morning Brief
 * for a given user using the supplied Supabase client (SSR user client or admin client).
 */
export async function generateDailyBriefForUser(
  supabase: SupabaseClient,
  userId: string,
  options?: {
    homeWeatherOverride?: HomeWeather;
    forceRegenerate?: boolean;
  }
): Promise<GenerateBriefResult> {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * DAY_MS).toISOString();
  const fourteenDaysAgo = new Date(now.getTime() - 14 * DAY_MS).toISOString();

  const [
    profileRes,
    membersRes,
    rhythmRes,
    vaultRes,
    dropsRes,
    recentBriefsRes,
    recentCardsRes,
    recentDebriefsRes,
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).single(),
    supabase.from("family_members").select("*").eq("user_id", userId),
    supabase.from("weekly_rhythm").select("*").eq("user_id", userId),
    supabase
      .from("vault_items")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("laura_drops")
      .select("*")
      .eq("user_id", userId)
      .in("status", ["pending", "surfaced"])
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("daily_briefs")
      .select("id, brief_date, home_weather")
      .eq("user_id", userId)
      .order("brief_date", { ascending: false })
      .limit(10),
    supabase
      .from("brief_cards")
      .select("*")
      .eq("user_id", userId)
      .in("status", ["done", "not_today"])
      .limit(120),
    supabase
      .from("debrief_entries")
      .select("*")
      .eq("user_id", userId)
      .gte("created_at", fourteenDaysAgo)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  if (profileRes.error || !profileRes.data) {
    throw new Error(profileRes.error?.message || "Profile not found.");
  }

  const profile = profileRes.data as Profile;
  const timeZone = profile.timezone || DEFAULT_TIMEZONE;
  const briefDate = getLocalDateString(now, timeZone);
  const dayOfWeek = getLocalDayOfWeek(now, timeZone);

  // If today's brief already exists and not forceRegenerate, return it immediately
  if (!options?.forceRegenerate) {
    const { data: existingBrief } = await supabase
      .from("daily_briefs")
      .select("*")
      .eq("user_id", userId)
      .eq("brief_date", briefDate)
      .maybeSingle();

    if (existingBrief) {
      const { data: existingCards } = await supabase
        .from("brief_cards")
        .select("*")
        .eq("brief_id", existingBrief.id)
        .order("position", { ascending: true });
      return {
        brief: existingBrief as DailyBrief,
        cards: (existingCards as BriefCard[] | null) ?? [],
        created: false,
      };
    }
  }

  const members = (membersRes.data as FamilyMember[] | null) ?? [];
  const rhythm = (rhythmRes.data as WeeklyRhythmRow[] | null) ?? [];
  const vaultItems = (vaultRes.data as VaultItem[] | null) ?? [];
  const drops = (dropsRes.data as LauraDrop[] | null) ?? [];
  const recentBriefRows =
    (recentBriefsRes.data as Array<{
      id: string;
      brief_date: string;
      home_weather: HomeWeather;
    }> | null) ?? [];
  const recentCards = (recentCardsRes.data as BriefCard[] | null) ?? [];
  const recentDebriefs = (recentDebriefsRes.data as DebriefEntry[] | null) ?? [];

  const homeWeather: HomeWeather =
    options?.homeWeatherOverride ??
    (profile.home_weather as HomeWeather) ??
    "busy";

  const rhythmToday = rhythm.find((r) => r.day_of_week === dayOfWeek);
  const dayType: DayType =
    rhythmToday?.day_type ??
    (dayOfWeek === 0 || dayOfWeek === 6 ? "weekend" : "office");

  // Build brief summaries for deterministic Coaching Gear Engine (excluding today if regenerating)
  const briefDateById = new Map(
    recentBriefRows.map((b) => [b.id, b.brief_date])
  );
  const priorBriefSummaries: CoachingBriefSummary[] = recentBriefRows
    .filter((b) => b.brief_date !== briefDate)
    .map((b) => {
      const doneCards = recentCards.filter(
        (c) => c.brief_id === b.id && c.status === "done"
      );
      const repairCards = doneCards.filter((c) => c.slot === "repair_action");
      const latestCompleted = doneCards
        .map((c) => c.completed_at)
        .filter((v): v is string => Boolean(v))
        .sort()
        .at(-1) ?? null;
      const latestRepair = repairCards
        .map((c) => c.completed_at)
        .filter((v): v is string => Boolean(v))
        .sort()
        .at(-1) ?? null;

      return {
        id: b.id,
        brief_date: b.brief_date,
        home_weather: b.home_weather,
        completed_count: doneCards.length,
        has_completed_repair_action: repairCards.length > 0,
        latest_completed_at: latestCompleted,
        latest_repair_completed_at: latestRepair,
      };
    });

  const gearResolution = resolveCoachingGear({
    now,
    homeWeather,
    currentGear: profile.active_gear,
    currentGearReason: profile.gear_reason,
    currentGearExpiresAt: profile.gear_expires_at,
    recentDrops: drops.map((d) => ({
      type: d.type,
      status: d.status,
      created_at: d.created_at,
    })),
    recentDebriefs: recentDebriefs.map((e) => ({
      created_at: e.created_at,
      entry_sentiment: e.entry_sentiment,
      fair_partner_feedback_detected: e.fair_partner_feedback_detected,
      detected_pattern_tags: e.detected_pattern_tags ?? [],
    })),
    recentBriefs: priorBriefSummaries,
  });

  // Update profile's active gear + weather if overridden
  await supabase
    .from("profiles")
    .update({
      active_gear: gearResolution.gear,
      gear_reason: gearResolution.reason,
      gear_expires_at: gearResolution.expiresAt,
      ...(options?.homeWeatherOverride
        ? {
            home_weather: options.homeWeatherOverride,
            weather_updated_at: now.toISOString(),
          }
        : {}),
    })
    .eq("id", userId);

  // Cooldown computation from last 30 days of brief_cards
  const blockedGestureKeys = computeBlockedGestureKeys(
    recentCards
      .filter((c) => {
        const refDate = c.completed_at ?? briefDateById.get(c.brief_id) ?? null;
        if (!refDate) return true;
        return Date.parse(refDate) >= Date.parse(thirtyDaysAgo);
      })
      .map((c) => ({
        gesture_key: c.gesture_key,
        status: c.status,
        completed_at: c.completed_at,
        brief_date: briefDateById.get(c.brief_id) ?? null,
      })),
    now
  );

  // Eligible Vault items (resurface_after is null or <= now)
  const eligibleVault = vaultItems.filter((item) => {
    if (!item.resurface_after) return true;
    return Date.parse(item.resurface_after) <= now.getTime();
  });

  // Laura Drops: pending off_my_plate (immediate), eligible hints (aged >= 7 days), recent pulses (< 72h)
  const pendingOffMyPlate = drops.filter(
    (d) => d.type === "off_my_plate" && d.status === "pending"
  );
  const eligibleHints = drops.filter(
    (d) =>
      d.type === "hint" &&
      d.status === "pending" &&
      now.getTime() - Date.parse(d.created_at) >= 7 * DAY_MS
  );
  const recentPulses = drops.filter(
    (d) =>
      d.type === "pulse" &&
      now.getTime() - Date.parse(d.created_at) <= 72 * 60 * 60 * 1000
  );

  // Unconsumed suggested_repair from most recent debrief
  const pendingRepairEntry = recentDebriefs.find(
    (e) => e.suggested_repair && !e.repair_consumed
  );

  const fallbackTransitionTime =
    dayType === "office"
      ? normalizeTimeForInput(profile.office_transition_time, "17:15")
      : normalizeTimeForInput(profile.wfh_transition_time, "17:00");

  const familyContext = members.map((m) => ({
    role: m.role,
    name: m.name,
    age: calculateAgeYearsMonths(m.birthdate, now)?.label ?? null,
    likes: m.likes,
    stressors_or_milestones: m.stressors_or_milestones,
    notes: m.notes,
  }));

  const contextPayload = {
    today_date: briefDate,
    timezone: timeZone,
    user_display_name: profile.display_name,
    day_type: dayType,
    home_weather: homeWeather,
    active_gear: gearResolution.gear,
    gear_reason: gearResolution.reason,
    low_friction_repair: gearResolution.lowFrictionRepair,
    schedule: {
      morning_push_time: normalizeTimeForInput(
        profile.morning_push_time,
        "06:45"
      ),
      office_transition_time: normalizeTimeForInput(
        profile.office_transition_time,
        "17:15"
      ),
      wfh_transition_time: normalizeTimeForInput(
        profile.wfh_transition_time,
        "17:00"
      ),
      recommended_transition_time: fallbackTransitionTime,
    },
    family_members: familyContext,
    blocked_gesture_keys: blockedGestureKeys,
    pending_off_my_plate_drops: pendingOffMyPlate.map((d) => ({
      id: d.id,
      content: d.content,
      created_at: d.created_at,
    })),
    eligible_hint_drops_7d_plus: eligibleHints.map((d) => ({
      id: d.id,
      content: d.content,
      created_at: d.created_at,
    })),
    recent_laura_pulses: recentPulses.map((d) => ({
      content: d.content,
      created_at: d.created_at,
    })),
    eligible_vault_items: eligibleVault.slice(0, 15).map((v) => ({
      id: v.id,
      subject: v.subject,
      note: v.note,
      tags: v.tags,
    })),
    pending_repair_suggestion: pendingRepairEntry?.suggested_repair ?? null,
    recent_debrief_patterns: Array.from(
      new Set(
        recentDebriefs.flatMap((e) => e.detected_pattern_tags ?? [])
      )
    ).slice(0, 10),
  };

  const generated = await generateMorningBrief(
    contextPayload,
    fallbackTransitionTime
  );

  // Upsert daily_briefs row (if regenerating, preserve existing push sent timestamps)
  const { data: existingToday } = await supabase
    .from("daily_briefs")
    .select("id, morning_push_sent_at, transition_push_sent_at")
    .eq("user_id", userId)
    .eq("brief_date", briefDate)
    .maybeSingle();

  let savedBrief: DailyBrief;

  if (existingToday) {
    const { data: updatedBrief, error: updateErr } = await supabase
      .from("daily_briefs")
      .update({
        day_type: dayType,
        home_weather: homeWeather,
        active_gear: gearResolution.gear,
        gear_reason: gearResolution.reason,
        brief_header: generated.brief_header,
        two_min_read: generated.two_min_read,
        push_notifications: generated.push_notifications,
      })
      .eq("id", existingToday.id)
      .select("*")
      .single();

    if (updateErr || !updatedBrief) {
      throw new Error(updateErr?.message || "Failed to update daily brief.");
    }
    savedBrief = updatedBrief as DailyBrief;

    // Clear old cards for today before inserting refreshed cards
    await supabase.from("brief_cards").delete().eq("brief_id", savedBrief.id);
  } else {
    const { data: insertedBrief, error: insertErr } = await supabase
      .from("daily_briefs")
      .insert({
        user_id: userId,
        brief_date: briefDate,
        day_type: dayType,
        home_weather: homeWeather,
        active_gear: gearResolution.gear,
        gear_reason: gearResolution.reason,
        brief_header: generated.brief_header,
        two_min_read: generated.two_min_read,
        push_notifications: generated.push_notifications,
      })
      .select("*")
      .single();

    if (insertErr || !insertedBrief) {
      throw new Error(insertErr?.message || "Failed to save daily brief.");
    }
    savedBrief = insertedBrief as DailyBrief;
  }

  const validSourceIds = new Set<string>([
    ...vaultItems.map((v) => v.id),
    ...drops.map((d) => d.id),
  ]);

  const cardRowsToInsert = generated.cards.map((card, index) => ({
    brief_id: savedBrief.id,
    user_id: userId,
    position: index,
    slot: card.slot,
    accent: card.accent,
    headline: card.headline,
    action: card.action,
    why_it_lands: card.why_it_lands,
    timing_window: card.timing_window,
    optional_script: card.optional_script,
    gesture_key: card.gesture_key,
    source_ref_id:
      card.source_ref_id && validSourceIds.has(card.source_ref_id)
        ? card.source_ref_id
        : null,
    status: "pending",
  }));

  const { data: insertedCards, error: cardsErr } = await supabase
    .from("brief_cards")
    .insert(cardRowsToInsert)
    .select("*")
    .order("position", { ascending: true });

  if (cardsErr) {
    throw new Error(cardsErr.message);
  }

  // Mark surfaced source references cleanly
  const referencedIds = generated.cards
    .map((c) => c.source_ref_id)
    .filter((id): id is string => Boolean(id));

  if (referencedIds.length > 0) {
    const vaultIdSet = new Set(vaultItems.map((v) => v.id));
    const dropIdSet = new Set(drops.map((d) => d.id));

    const surfacedVaultIds = referencedIds.filter((id) => vaultIdSet.has(id));
    const surfacedDropIds = referencedIds.filter((id) => dropIdSet.has(id));

    if (surfacedVaultIds.length > 0) {
      await supabase
        .from("vault_items")
        .update({ last_surfaced_at: now.toISOString() })
        .in("id", surfacedVaultIds)
        .eq("user_id", userId);
    }
    if (surfacedDropIds.length > 0) {
      await supabase
        .from("laura_drops")
        .update({ status: "surfaced" })
        .in("id", surfacedDropIds)
        .eq("user_id", userId);
    }
  }

  // Mark pending repair consumed if a repair_action card was generated
  if (
    pendingRepairEntry &&
    generated.cards.some((c) => c.slot === "repair_action")
  ) {
    await supabase
      .from("debrief_entries")
      .update({ repair_consumed: true })
      .eq("id", pendingRepairEntry.id)
      .eq("user_id", userId);
  }

  return {
    brief: savedBrief,
    cards: (insertedCards as BriefCard[] | null) ?? [],
    created: true,
  };
}
