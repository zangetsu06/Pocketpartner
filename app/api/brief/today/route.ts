import { NextResponse } from "next/server";
import { getAuthenticatedClient } from "@/lib/supabase/server";
import { DEFAULT_TIMEZONE, getLocalDateString } from "@/lib/dates";
import type { BriefCard, DailyBrief, Profile } from "@/types/database";

type DailyBriefWithCards = DailyBrief & {
  brief_cards?: BriefCard[] | null;
};

export async function GET() {
  const { supabase, userId } = await getAuthenticatedClient();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [profileRes, briefsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("timezone, home_weather, active_gear, gear_reason")
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("daily_briefs")
      .select("*, brief_cards(*)")
      .eq("user_id", userId)
      .order("brief_date", { ascending: false })
      .limit(2),
  ]);

  const profile = profileRes.data as Pick<
    Profile,
    "timezone" | "home_weather" | "active_gear" | "gear_reason"
  > | null;

  const timeZone = profile?.timezone || DEFAULT_TIMEZONE;
  const briefDate = getLocalDateString(new Date(), timeZone);

  let brief: DailyBrief | null = null;
  let cards: BriefCard[] = [];

  if (!briefsRes.error && Array.isArray(briefsRes.data)) {
    const matched = (briefsRes.data as DailyBriefWithCards[]).find(
      (row) => row.brief_date === briefDate
    );
    if (matched) {
      const { brief_cards: embeddedCards, ...briefOnly } = matched;
      brief = briefOnly;
      cards = [...(embeddedCards ?? [])].sort((a, b) => a.position - b.position);
    }
  } else {
    const { data: briefData, error } = await supabase
      .from("daily_briefs")
      .select("*")
      .eq("user_id", userId)
      .eq("brief_date", briefDate)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    brief = briefData as DailyBrief | null;
    if (brief) {
      const { data: cardRows } = await supabase
        .from("brief_cards")
        .select("*")
        .eq("brief_id", brief.id)
        .order("position", { ascending: true });
      cards = (cardRows as BriefCard[] | null) ?? [];
    }
  }

  return NextResponse.json({
    briefDate,
    homeWeather: profile?.home_weather ?? "busy",
    activeGear: profile?.active_gear ?? "chief_of_staff",
    gearReason: profile?.gear_reason ?? null,
    brief,
    cards,
  });
}
