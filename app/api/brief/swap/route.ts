import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { computeBlockedGestureKeys } from "@/lib/cooldowns";
import { calculateAgeYearsMonths } from "@/lib/dates";
import { generateCardSwap } from "@/lib/ai/gemini";
import type {
  BriefCard,
  DailyBrief,
  FamilyMember,
  VaultItem,
} from "@/types/database";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as { cardId?: string };
  if (!body.cardId) {
    return NextResponse.json({ error: "cardId is required" }, { status: 400 });
  }

  const { data: targetCardData, error: cardErr } = await supabase
    .from("brief_cards")
    .select("*")
    .eq("id", body.cardId)
    .eq("user_id", user.id)
    .single();

  if (cardErr || !targetCardData) {
    return NextResponse.json({ error: "Card not found" }, { status: 404 });
  }

  const targetCard = targetCardData as BriefCard;
  const now = new Date();
  const thirtyDaysAgo = new Date(
    now.getTime() - 30 * 24 * 60 * 60 * 1000
  ).toISOString();

  const [briefRes, siblingCardsRes, historyCardsRes, membersRes, vaultRes] =
    await Promise.all([
      supabase
        .from("daily_briefs")
        .select("*")
        .eq("id", targetCard.brief_id)
        .eq("user_id", user.id)
        .single(),
      supabase
        .from("brief_cards")
        .select("*")
        .eq("brief_id", targetCard.brief_id)
        .eq("user_id", user.id),
      supabase
        .from("brief_cards")
        .select("gesture_key, status, completed_at")
        .eq("user_id", user.id)
        .in("status", ["done", "not_today"])
        .gte("completed_at", thirtyDaysAgo),
      supabase.from("family_members").select("*").eq("user_id", user.id),
      supabase
        .from("vault_items")
        .select("*")
        .eq("user_id", user.id)
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(12),
    ]);

  const brief = briefRes.data as DailyBrief | null;
  if (!brief) {
    return NextResponse.json({ error: "Brief not found" }, { status: 404 });
  }

  const siblingCards = (siblingCardsRes.data as BriefCard[] | null) ?? [];
  const historyCards =
    (historyCardsRes.data as Array<{
      gesture_key: string;
      status: string;
      completed_at: string | null;
    }> | null) ?? [];
  const members = (membersRes.data as FamilyMember[] | null) ?? [];
  const vaultItems = (vaultRes.data as VaultItem[] | null) ?? [];

  const blockedKeys = computeBlockedGestureKeys(historyCards, now);
  const activeBriefKeys = siblingCards.map((c) => c.gesture_key);

  try {
    const replacement = await generateCardSwap({
      day_type: brief.day_type,
      home_weather: brief.home_weather,
      active_gear: brief.active_gear,
      card_to_replace: {
        slot: targetCard.slot,
        accent: targetCard.accent,
        headline: targetCard.headline,
        action: targetCard.action,
        gesture_key: targetCard.gesture_key,
      },
      blocked_gesture_keys: blockedKeys,
      active_brief_gesture_keys: activeBriefKeys,
      family_members: members.map((m) => ({
        role: m.role,
        name: m.name,
        age: calculateAgeYearsMonths(m.birthdate, now)?.label ?? null,
        likes: m.likes,
        stressors_or_milestones: m.stressors_or_milestones,
      })),
      vault_items: vaultItems.map((v) => ({
        id: v.id,
        subject: v.subject,
        note: v.note,
      })),
    });

    const validVaultIds = new Set(vaultItems.map((v) => v.id));

    // Mark original card as swapped and insert the replacement at the same position
    await supabase
      .from("brief_cards")
      .update({ status: "swapped" })
      .eq("id", targetCard.id)
      .eq("user_id", user.id);

    const { data: newCard, error: insertErr } = await supabase
      .from("brief_cards")
      .insert({
        brief_id: targetCard.brief_id,
        user_id: user.id,
        position: targetCard.position,
        slot: replacement.slot,
        accent: replacement.accent,
        headline: replacement.headline,
        action: replacement.action,
        why_it_lands: replacement.why_it_lands,
        timing_window: replacement.timing_window,
        optional_script: replacement.optional_script,
        gesture_key: replacement.gesture_key,
        source_ref_id:
          replacement.source_ref_id &&
          validVaultIds.has(replacement.source_ref_id)
            ? replacement.source_ref_id
            : null,
        status: "pending",
      })
      .select("*")
      .single();

    if (insertErr || !newCard) {
      return NextResponse.json(
        { error: insertErr?.message ?? "Failed to save swapped card" },
        { status: 500 }
      );
    }

    return NextResponse.json({ card: newCard });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to generate card swap.",
      },
      { status: 500 }
    );
  }
}
