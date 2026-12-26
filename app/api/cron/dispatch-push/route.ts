import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendPushToUser } from "@/lib/push";
import {
  DEFAULT_TIMEZONE,
  getLocalDateString,
  getLocalMinutesOfDay,
  parseTimeToMinutes,
} from "@/lib/dates";
import type { DailyBrief, Profile } from "@/types/database";

export const dynamic = "force-dynamic";

const DISPATCH_WINDOW_MINUTES = 45;

function isWithinDispatchWindow(
  currentMinutes: number,
  targetMinutes: number | null
): boolean {
  if (targetMinutes === null) return false;
  const diff = currentMinutes - targetMinutes;
  return diff >= 0 && diff <= DISPATCH_WINDOW_MINUTES;
}

export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const admin = createAdminClient();
    const { data: profilesData, error } = await admin
      .from("profiles")
      .select(
        "id, timezone, morning_push_time, office_transition_time, wfh_transition_time"
      );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const profiles =
      (profilesData as Array<
        Pick<
          Profile,
          | "id"
          | "timezone"
          | "morning_push_time"
          | "office_transition_time"
          | "wfh_transition_time"
        >
      > | null) ?? [];

    const now = new Date();
    let morningSent = 0;
    let transitionSent = 0;
    let prunedSubscriptions = 0;
    const errors: Array<{ userId: string; error: string }> = [];

    for (const profile of profiles) {
      try {
        const timeZone = profile.timezone || DEFAULT_TIMEZONE;
        const briefDate = getLocalDateString(now, timeZone);
        const nowMinutes = getLocalMinutesOfDay(now, timeZone);

        const { data: briefData } = await admin
          .from("daily_briefs")
          .select("*")
          .eq("user_id", profile.id)
          .eq("brief_date", briefDate)
          .maybeSingle();

        const brief = briefData as DailyBrief | null;
        if (!brief || !brief.push_notifications) continue;

        // Hard cap: max 2 pushes per day (morning_push_sent_at + transition_push_sent_at)
        if (brief.morning_push_sent_at && brief.transition_push_sent_at) {
          continue;
        }

        // 1. Morning Ping
        const morningTarget = parseTimeToMinutes(
          profile.morning_push_time || "06:45"
        );
        if (
          !brief.morning_push_sent_at &&
          isWithinDispatchWindow(nowMinutes, morningTarget)
        ) {
          const ping = brief.push_notifications.morning_ping;
          const result = await sendPushToUser(admin, profile.id, {
            title: ping?.title || "Morning brief ready",
            body: ping?.body || "Two minutes to set the tone for today.",
            url: "/",
            tag: `pocketpartner-morning-${briefDate}`,
          });
          prunedSubscriptions += result.pruned;

          if (result.sent > 0) {
            await admin
              .from("daily_briefs")
              .update({ morning_push_sent_at: now.toISOString() })
              .eq("id", brief.id);
            morningSent += 1;
          }
        }

        // 2. Work-to-Home Transition Ping
        const fallbackTransition =
          brief.day_type === "office"
            ? profile.office_transition_time || "17:15"
            : profile.wfh_transition_time || "17:00";

        const transitionTarget =
          parseTimeToMinutes(
            brief.push_notifications.transition_ping?.recommended_time_24h
          ) ?? parseTimeToMinutes(fallbackTransition);

        if (
          !brief.transition_push_sent_at &&
          isWithinDispatchWindow(nowMinutes, transitionTarget)
        ) {
          const ping = brief.push_notifications.transition_ping;
          const result = await sendPushToUser(admin, profile.id, {
            title: ping?.title || "Evening reset",
            body:
              ping?.body || "Take a breath before stepping into the evening.",
            url: "/",
            tag: `pocketpartner-transition-${briefDate}`,
          });
          prunedSubscriptions += result.pruned;

          if (result.sent > 0) {
            await admin
              .from("daily_briefs")
              .update({ transition_push_sent_at: now.toISOString() })
              .eq("id", brief.id);
            transitionSent += 1;
          }
        }
      } catch (err) {
        errors.push({
          userId: profile.id,
          error: err instanceof Error ? err.message : "Unknown error",
        });
      }
    }

    return NextResponse.json({
      ok: true,
      checked: profiles.length,
      morningSent,
      transitionSent,
      prunedSubscriptions,
      errors,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Push dispatch cron job failed.",
      },
      { status: 500 }
    );
  }
}
