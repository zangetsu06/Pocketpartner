import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { DayType } from "@/types/database";

const VALID_DAY_TYPES = new Set<DayType>(["office", "wfh", "weekend"]);

export async function PATCH(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    day_of_week?: number;
    day_type?: DayType;
  };

  if (
    typeof body.day_of_week !== "number" ||
    body.day_of_week < 0 ||
    body.day_of_week > 6 ||
    !body.day_type ||
    !VALID_DAY_TYPES.has(body.day_type)
  ) {
    return NextResponse.json(
      { error: "Invalid day_of_week (0-6) or day_type" },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("weekly_rhythm")
    .upsert(
      {
        user_id: user.id,
        day_of_week: body.day_of_week,
        day_type: body.day_type,
      },
      { onConflict: "user_id,day_of_week" }
    )
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ rhythm: data });
}
