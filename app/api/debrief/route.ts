import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateDebriefReply } from "@/lib/ai/gemini";
import { resolveCoachingGear } from "@/lib/coaching-engine";
import { calculateAgeYearsMonths } from "@/lib/dates";
import type {
  BriefCard,
  CoachingGear,
  DebriefEntry,
  FamilyMember,
  HomeWeather,
  LauraDrop,
  Profile,
} from "@/types/database";

const DAY_MS = 24 * 60 * 60 * 1000;

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as { message?: string };
  const userMessage = body.message?.trim();

  if (!userMessage) {
    return NextResponse.json(
      { error: "Please write or speak a message first." },
      { status: 400 }
    );
  }

  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * DAY_MS).toISOString();
  const fourteenDaysAgo = new Date(now.getTime() - 14 * DAY_MS).toISOString();

  const [
    profileRes,
    membersRes,
    recentDebriefsRes,
    recentWinsRes,
    recentDropsRes,
    recentBriefsRes,
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase.from("family_members").select("*").eq("user_id", user.id),
    supabase
      .from("debrief_entries")
      .select("*")
      .eq("user_id", user.id)
      .gte("created_at", fourteenDaysAgo)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("brief_cards")
      .select("id, brief_id, slot, headline, action, completed_at")
      .eq("user_id", user.id)
      .eq("status", "done")
      .gte("completed_at", thirtyDaysAgo)
      .order("completed_at", { ascending: false })
      .limit(25),
    supabase
      .from("laura_drops")
      .select("*")
      .eq("user_id", user.id)
      .in("status", ["pending", "surfaced"])
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("daily_briefs")
      .select("id, brief_date, home_weather")
      .eq("user_id", user.id)
      .order("brief_date", { ascending: false })
      .limit(6),
  ]);

  if (profileRes.error || !profileRes.data) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const profile = profileRes.data as Profile;
  const members = (membersRes.data as FamilyMember[] | null) ?? [];
  const recentDebriefs = (recentDebriefsRes.data as DebriefEntry[] | null) ?? [];
  const recentWins =
    (recentWinsRes.data as Array<
      Pick<BriefCard, "id" | "brief_id" | "slot" | "headline" | "action" | "completed_at">
    > | null) ?? [];
  const recentDrops = (recentDropsRes.data as LauraDrop[] | null) ?? [];
  const recentBriefRows =
    (recentBriefsRes.data as Array<{
      id: string;
      brief_date: string;
      home_weather: HomeWeather;
    }> | null) ?? [];

  // Aggregate recent pattern tag frequencies over 14 days
  const patternCounts: Record<string, number> = {};
  for (const d of recentDebriefs) {
    for (const tag of d.detected_pattern_tags ?? []) {
      const normalized = tag.trim().toLowerCase();
      if (!normalized) continue;
      patternCounts[normalized] = (patternCounts[normalized] ?? 0) + 1;
    }
  }

  try {
    const aiResult = await generateDebriefReply({
      user_message: userMessage,
      active_gear: profile.active_gear,
      gear_reason: profile.gear_reason,
      home_weather: profile.home_weather,
      family_members: members.map((m) => ({
        role: m.role,
        name: m.name,
        age: calculateAgeYearsMonths(m.birthdate, now)?.label ?? null,
        stressors_or_milestones: m.stressors_or_milestones,
      })),
      recent_wins: recentWins.slice(0, 10).map((w) => ({
        headline: w.headline,
        completed_at: w.completed_at,
      })),
      recent_patterns: patternCounts,
      recent_conversation: recentDebriefs.slice(0, 4).map((e) => ({
        created_at: e.created_at,
        user_message: e.user_message,
        coach_reply: e.coach_reply,
        sentiment: e.entry_sentiment,
      })),
    });

    // Save debrief_entries row
    const { data: savedEntryData, error: saveErr } = await supabase
      .from("debrief_entries")
      .insert({
        user_id: user.id,
        user_message: userMessage,
        coach_reply: aiResult.coach_reply,
        entry_sentiment: aiResult.entry_sentiment,
        fair_partner_feedback_detected: aiResult.fair_partner_feedback_detected,
        detected_pattern_tags: aiResult.detected_pattern_tags ?? [],
        gear_recommendation: aiResult.gear_recommendation,
        suggested_repair: aiResult.suggested_repair_for_next_brief,
        repair_consumed: false,
      })
      .select("*")
      .single();

    if (saveErr || !savedEntryData) {
      return NextResponse.json(
        { error: saveErr?.message ?? "Failed to save debrief entry" },
        { status: 500 }
      );
    }

    const savedEntry = savedEntryData as DebriefEntry;

    // Silently persist any extracted Vault items
    let savedVaultCount = 0;
    if (aiResult.extracted_vault_items?.length > 0) {
      const vaultRows = aiResult.extracted_vault_items
        .filter((v) => v.note?.trim())
        .map((v) => ({
          user_id: user.id,
          subject: v.subject,
          note: v.note.trim(),
          tags: (v.tags ?? [])
            .map((t) => t.trim().toLowerCase().replace(/\s+/g, "_"))
            .filter(Boolean),
          source: "debrief",
          resurface_after: null,
          status: "active",
        }));

      if (vaultRows.length > 0) {
        const { error: vaultErr } = await supabase
          .from("vault_items")
          .insert(vaultRows);
        if (!vaultErr) {
          savedVaultCount = vaultRows.length;
        }
      }
    }

    // Recompute Coaching Gear deterministically with the newly inserted entry included
    const allRecentDebriefs = [savedEntry, ...recentDebriefs];
    const gearResolution = resolveCoachingGear({
      now,
      homeWeather: (profile.home_weather as HomeWeather) ?? "busy",
      currentGear: profile.active_gear,
      currentGearReason: profile.gear_reason,
      currentGearExpiresAt: profile.gear_expires_at,
      recentDrops: recentDrops.map((d) => ({
        type: d.type,
        status: d.status,
        created_at: d.created_at,
      })),
      recentDebriefs: allRecentDebriefs.map((e) => ({
        created_at: e.created_at,
        entry_sentiment: e.entry_sentiment,
        fair_partner_feedback_detected: e.fair_partner_feedback_detected,
        detected_pattern_tags: e.detected_pattern_tags ?? [],
      })),
      recentBriefs: recentBriefRows.map((b) => {
        const doneInBrief = recentWins.filter((w) => w.brief_id === b.id);
        const repairsInBrief = doneInBrief.filter(
          (w) => w.slot === "repair_action"
        );
        return {
          id: b.id,
          brief_date: b.brief_date,
          home_weather: b.home_weather,
          completed_count: doneInBrief.length,
          has_completed_repair_action: repairsInBrief.length > 0,
          latest_completed_at:
            doneInBrief
              .map((w) => w.completed_at)
              .filter((x): x is string => Boolean(x))
              .sort()
              .at(-1) ?? null,
          latest_repair_completed_at:
            repairsInBrief
              .map((w) => w.completed_at)
              .filter((x): x is string => Boolean(x))
              .sort()
              .at(-1) ?? null,
        };
      }),
    });

    let finalGear: CoachingGear = gearResolution.gear;
    let finalReason: string | null = gearResolution.reason;
    let finalExpiresAt: string | null = gearResolution.expiresAt;

    // Honor explicit coach recommendation when deterministic engine is at baseline
    if (
      gearResolution.gear === "chief_of_staff" &&
      aiResult.gear_recommendation?.action === "shift" &&
      aiResult.gear_recommendation.target_gear !== "chief_of_staff"
    ) {
      finalGear = aiResult.gear_recommendation.target_gear;
      finalReason = aiResult.gear_recommendation.reason;
      const hours = Math.max(
        12,
        Math.min(72, aiResult.gear_recommendation.duration_hours || 48)
      );
      finalExpiresAt = new Date(now.getTime() + hours * 60 * 60 * 1000).toISOString();
    }

    const gearShifted = finalGear !== profile.active_gear;

    await supabase
      .from("profiles")
      .update({
        active_gear: finalGear,
        gear_reason: finalReason,
        gear_expires_at: finalExpiresAt,
      })
      .eq("id", user.id);

    return NextResponse.json({
      entry: savedEntry,
      activeGear: finalGear,
      gearReason: finalReason,
      gearShifted,
      savedVaultCount,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to generate debrief reply.",
      },
      { status: 500 }
    );
  }
}
