import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_TIMEZONE, getLocalDateString } from "@/lib/dates";
import type { BriefCard, DailyBrief, Profile } from "@/types/database";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: profileData } = await supabase
    .from("profiles")
    .select("timezone, home_weather, active_gear, gear_reason")
    .eq("id", user.id)
    .maybeSingle();

  const profile = profileData as Pick<
    Profile,
    "timezone" | "home_weather" | "active_gear" | "gear_reason"
  > | null;

  const timeZone = profile?.timezone || DEFAULT_TIMEZONE;
  const briefDate = getLocalDateString(new Date(), timeZone);

  const { data: briefData, error } = await supabase
    .from("daily_briefs")
    .select("*")
    .eq("user_id", user.id)
    .eq("brief_date", briefDate)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const brief = briefData as DailyBrief | null;
  let cards: BriefCard[] = [];

  if (brief) {
    const { data: cardRows } = await supabase
      .from("brief_cards")
      .select("*")
      .eq("brief_id", brief.id)
      .order("position", { ascending: true });
    cards = (cardRows as BriefCard[] | null) ?? [];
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
