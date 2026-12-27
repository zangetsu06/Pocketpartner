import { redirect } from "next/navigation";
import { getRequestAuth } from "@/lib/supabase/request-auth";
import {
  DEFAULT_TIMEZONE,
  formatEditorialDate,
  getLocalDateString,
} from "@/lib/dates";
import { TodayView } from "@/components/TodayView";
import type { BriefCard, DailyBrief, HomeWeather, Profile } from "@/types/database";

export const dynamic = "force-dynamic";

type DailyBriefWithCards = DailyBrief & {
  brief_cards?: BriefCard[] | null;
};

export default async function TodayPage() {
  const { supabase, userId } = await getRequestAuth();

  if (!userId) {
    redirect("/login");
  }

  const [profileRes, briefsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, timezone, home_weather")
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
    "display_name" | "timezone" | "home_weather"
  > | null;
  const now = new Date();
  const timeZone = profile?.timezone || DEFAULT_TIMEZONE;
  const todayDate = getLocalDateString(now, timeZone);
  const dateLabel = formatEditorialDate(now, timeZone);

  let brief: DailyBrief | null = null;
  let cards: BriefCard[] = [];

  if (!briefsRes.error && Array.isArray(briefsRes.data)) {
    const matched = (briefsRes.data as DailyBriefWithCards[]).find(
      (row) => row.brief_date === todayDate
    );
    if (matched) {
      const { brief_cards: embeddedCards, ...briefOnly } = matched;
      brief = briefOnly;
      cards = [...(embeddedCards ?? [])].sort((a, b) => a.position - b.position);
    }
  } else {
    const { data: briefData } = await supabase
      .from("daily_briefs")
      .select("*")
      .eq("user_id", userId)
      .eq("brief_date", todayDate)
      .maybeSingle();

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
