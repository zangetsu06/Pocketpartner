import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { BriefCard } from "@/types/database";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    cardId?: string;
    action?: "done" | "not_today";
  };

  if (
    !body.cardId ||
    (body.action !== "done" && body.action !== "not_today")
  ) {
    return NextResponse.json(
      { error: "cardId and valid action ('done' | 'not_today') are required" },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();

  const { data: updatedCardData, error } = await supabase
    .from("brief_cards")
    .update({
      status: body.action,
      completed_at: nowIso,
    })
    .eq("id", body.cardId)
    .eq("user_id", user.id)
    .select("*")
    .single();

  if (error || !updatedCardData) {
    return NextResponse.json(
      { error: error?.message ?? "Card not found" },
      { status: 404 }
    );
  }

  const card = updatedCardData as BriefCard;

  if (body.action === "done") {
    // If this card came from Laura's Drop Box (off_her_plate / hint), mark the drop handled
    if (card.source_ref_id) {
      await supabase
        .from("laura_drops")
        .update({ status: "handled" })
        .eq("id", card.source_ref_id)
        .eq("user_id", user.id);
    }

    // Step down direct_coach to chief_of_staff immediately upon completing a repair_action
    if (card.slot === "repair_action") {
      await supabase
        .from("profiles")
        .update({
          active_gear: "chief_of_staff",
          gear_reason: "Repair action completed — returning to steady Chief of Staff rhythm.",
          gear_expires_at: null,
        })
        .eq("id", user.id)
        .eq("active_gear", "direct_coach");
    }
  }

  return NextResponse.json({ card });
}
