import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DebriefView } from "@/components/DebriefView";
import type {
  BriefCard,
  CoachingGear,
  DebriefEntry,
  Profile,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function DebriefPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const thirtyDaysAgo = new Date(
    Date.now() - 30 * 24 * 60 * 60 * 1000
  ).toISOString();

  const [profileRes, entriesRes, winsCardsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("active_gear, gear_reason")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("debrief_entries")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("brief_cards")
      .select("*")
      .eq("user_id", user.id)
      .eq("status", "done")
      .gte("completed_at", thirtyDaysAgo)
      .order("completed_at", { ascending: false })
      .limit(40),
  ]);

  const profile = profileRes.data as Pick<
    Profile,
    "active_gear" | "gear_reason"
  > | null;
  const entries = (entriesRes.data as DebriefEntry[] | null) ?? [];
  const completedCards = (winsCardsRes.data as BriefCard[] | null) ?? [];
  const winDebriefs = entries.filter(
    (e) =>
      e.entry_sentiment === "win" &&
      new Date(e.created_at).getTime() >= new Date(thirtyDaysAgo).getTime()
  );

  return (
    <DebriefView
      initialGear={(profile?.active_gear as CoachingGear) ?? "chief_of_staff"}
      initialGearReason={profile?.gear_reason ?? null}
      initialEntries={entries}
      initialWins={{ completedCards, winDebriefs }}
    />
  );
}
