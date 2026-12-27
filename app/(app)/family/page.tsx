import { redirect } from "next/navigation";
import { getRequestAuth } from "@/lib/supabase/request-auth";
import { FamilyView } from "@/components/FamilyView";
import { DEFAULT_TIMEZONE } from "@/lib/dates";
import type {
  FamilyMember,
  Profile,
  WeeklyRhythmRow,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function FamilyPage() {
  const { supabase, userId } = await getRequestAuth();

  if (!userId) {
    redirect("/login");
  }

  const [profileRes, membersRes, rhythmRes, pushRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    supabase.from("family_members").select("*").eq("user_id", userId),
    supabase
      .from("weekly_rhythm")
      .select("*")
      .eq("user_id", userId)
      .order("day_of_week", { ascending: true }),
    supabase
      .from("push_subscriptions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId),
  ]);

  const profile: Profile = (profileRes.data as Profile | null) ?? {
    id: userId,
    display_name: null,
    timezone: DEFAULT_TIMEZONE,
    dropbox_token: "",
    home_weather: "busy",
    weather_updated_at: null,
    active_gear: "chief_of_staff",
    gear_reason: null,
    gear_expires_at: null,
    morning_push_time: "06:45",
    office_transition_time: "17:15",
    wfh_transition_time: "17:00",
  };

  const members = (membersRes.data as FamilyMember[] | null) ?? [];
  const rhythm = (rhythmRes.data as WeeklyRhythmRow[] | null) ?? [];
  const pushCount = pushRes.count ?? 0;

  return (
    <FamilyView
      initialProfile={profile}
      initialMembers={members}
      initialRhythm={rhythm}
      initialPushCount={pushCount}
      appUrl={process.env.NEXT_PUBLIC_APP_URL ?? ""}
    />
  );
}
