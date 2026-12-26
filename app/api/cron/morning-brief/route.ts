import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateDailyBriefForUser } from "@/lib/brief-service";
import type { Profile } from "@/types/database";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const admin = createAdminClient();
    const { data: profilesData, error } = await admin
      .from("profiles")
      .select("id, timezone");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const profiles = (profilesData as Array<Pick<Profile, "id" | "timezone">> | null) ?? [];
    let created = 0;
    let skipped = 0;
    const errors: Array<{ userId: string; error: string }> = [];

    for (const profile of profiles) {
      try {
        const result = await generateDailyBriefForUser(admin, profile.id, {
          forceRegenerate: false,
        });
        if (result.created) {
          created += 1;
        } else {
          skipped += 1;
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
      processed: profiles.length,
      created,
      skipped,
      errors,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Morning brief cron job failed.",
      },
      { status: 500 }
    );
  }
}
