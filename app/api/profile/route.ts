import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { HomeWeather } from "@/types/database";

const VALID_WEATHERS = new Set<HomeWeather>(["survival", "busy", "good"]);

export async function PATCH(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;

  const updates: Record<string, unknown> = {};

  if (typeof body.home_weather === "string") {
    if (!VALID_WEATHERS.has(body.home_weather as HomeWeather)) {
      return NextResponse.json(
        { error: "Invalid home_weather value" },
        { status: 400 }
      );
    }
    updates.home_weather = body.home_weather;
    updates.weather_updated_at = new Date().toISOString();
  }

  if (typeof body.display_name === "string") {
    updates.display_name = body.display_name.trim() || null;
  }

  if (typeof body.timezone === "string" && body.timezone.trim()) {
    try {
      new Intl.DateTimeFormat("en-AU", { timeZone: body.timezone.trim() });
      updates.timezone = body.timezone.trim();
    } catch {
      return NextResponse.json(
        { error: "Invalid IANA timezone" },
        { status: 400 }
      );
    }
  }

  const timeRegex = /^\d{2}:\d{2}(:\d{2})?$/;
  for (const field of [
    "morning_push_time",
    "office_transition_time",
    "wfh_transition_time",
  ] as const) {
    if (typeof body[field] === "string") {
      if (!timeRegex.test(body[field] as string)) {
        return NextResponse.json(
          { error: `Invalid ${field} format (expected HH:MM)` },
          { status: 400 }
        );
      }
      updates[field] = body[field];
    }
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No valid fields to update" },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("profiles")
    .update(updates)
    .eq("id", user.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ profile: data });
}
