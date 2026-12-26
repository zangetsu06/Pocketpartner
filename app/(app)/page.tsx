import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_TIMEZONE,
  formatEditorialDate,
  getLocalDateString,
} from "@/lib/dates";
import { TodayView } from "@/components/TodayView";
import type { BriefCard, DailyBrief, HomeWeather, Profile } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function TodayPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profileData } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  const profile = profileData as Profile | null;
  const timeZone = profile?.timezone || DEFAULT_TIMEZONE;
  const todayDate = getLocalDateString(new Date(), timeZone);
  const dateLabel = formatEditorialDate(new Date(), timeZone);

  const { data: briefData } = await supabase
    .from("daily_briefs")
    .select("*")
    .eq("user_id", user.id)
    .eq("brief_date", todayDate)
    .maybeSingle();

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

  return (
    <TodayView
      initialDateLabel={dateLabel}
      initialWeather={(profile?.home_weather as HomeWeather) ?? "busy"}
      initialBrief={brief}
      initialCards={cards}
      displayName={profile?.display_name ?? null}
    />
  );
}
