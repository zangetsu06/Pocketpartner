import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { classifyVaultCapture } from "@/lib/ai/gemini";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    rawText?: string;
    note?: string;
  };
  const rawText = (body.rawText ?? body.note ?? "").trim();

  if (!rawText) {
    return NextResponse.json(
      { error: "Note text is required" },
      { status: 400 }
    );
  }

  try {
    const classified = await classifyVaultCapture(rawText);
    const resurfaceAfter =
      classified.resurface_after_days > 0
        ? new Date(
            Date.now() + classified.resurface_after_days * 24 * 60 * 60 * 1000
          ).toISOString()
        : null;

    const { data, error } = await supabase
      .from("vault_items")
      .insert({
        user_id: user.id,
        subject: classified.subject,
        note: classified.cleaned_note,
        tags: classified.tags,
        source: "quick_capture",
        resurface_after: resurfaceAfter,
        status: "active",
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ item: data });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to save note to Vault.",
      },
      { status: 500 }
    );
  }
}
