import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { LauraDropType } from "@/types/database";

const VALID_TYPES = new Set<LauraDropType>(["hint", "off_my_plate", "pulse"]);
const DEFAULT_PULSE_CONTENT =
  "Heads-up: I'm feeling stretched thin this week";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const cleanToken = token?.trim();

  if (!cleanToken) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    type?: LauraDropType;
    content?: string;
  };

  if (!body.type || !VALID_TYPES.has(body.type)) {
    return NextResponse.json(
      { error: "Invalid drop type ('hint' | 'off_my_plate' | 'pulse')" },
      { status: 400 }
    );
  }

  const trimmedContent = (body.content ?? "").trim();
  const finalContent =
    body.type === "pulse"
      ? trimmedContent || DEFAULT_PULSE_CONTENT
      : trimmedContent;

  if (!finalContent) {
    return NextResponse.json(
      { error: "Please add a short note before sending." },
      { status: 400 }
    );
  }

  if (finalContent.length > 2000) {
    return NextResponse.json(
      { error: "Note is a little too long (max 2000 characters)." },
      { status: 400 }
    );
  }

  try {
    const admin = createAdminClient();
    const { data: profile, error: lookupErr } = await admin
      .from("profiles")
      .select("id")
      .eq("dropbox_token", cleanToken)
      .maybeSingle();

    if (lookupErr || !profile) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const { error: insertErr } = await admin.from("laura_drops").insert({
      user_id: profile.id,
      type: body.type,
      content: finalContent,
      status: "pending",
    });

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    // Pulse immediately shifts profiles.active_gear to 'steady_mate' for 48h
    if (body.type === "pulse") {
      const expiresAt = new Date(
        Date.now() + 48 * 60 * 60 * 1000
      ).toISOString();

      await admin
        .from("profiles")
        .update({
          active_gear: "steady_mate",
          gear_reason:
            "Laura sent a Quick Pulse — keeping things light and supportive for the next 48 hours.",
          gear_expires_at: expiresAt,
        })
        .eq("id", profile.id);
    }

    return NextResponse.json({
      ok: true,
      message: "Tucked away safely.",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to save Drop Box item.",
      },
      { status: 500 }
    );
  }
}
