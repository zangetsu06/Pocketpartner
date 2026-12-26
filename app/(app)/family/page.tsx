import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { FamilyView } from "@/components/FamilyView";
import { DEFAULT_TIMEZONE } from "@/lib/dates";
import type {
  FamilyMember,
  Profile,
  WeeklyRhythmRow,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function FamilyPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [profileRes, membersRes, rhythmRes, pushRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("family_members").select("*").eq("user_id", user.id),
    supabase
      .from("weekly_rhythm")
      .select("*")
      .eq("user_id", user.id)
      .order("day_of_week", { ascending: true }),
    supabase
      .from("push_subscriptions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id),
  ]);

  const profile: Profile = (profileRes.data as Profile | null) ?? {
    id: user.id,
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
