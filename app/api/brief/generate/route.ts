import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateDailyBriefForUser } from "@/lib/brief-service";
import type { HomeWeather } from "@/types/database";

const VALID_WEATHERS = new Set<HomeWeather>(["survival", "busy", "good"]);

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    homeWeather?: HomeWeather;
    forceRegenerate?: boolean;
  };

  const homeWeatherOverride =
    body.homeWeather && VALID_WEATHERS.has(body.homeWeather)
      ? body.homeWeather
      : undefined;

  try {
    const result = await generateDailyBriefForUser(supabase, user.id, {
      homeWeatherOverride,
      forceRegenerate: Boolean(body.forceRegenerate),
    });

    return NextResponse.json({
      brief: result.brief,
      cards: result.cards,
      created: result.created,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to generate today's brief.",
      },
      { status: 500 }
    );
  }
}
