import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function PATCH(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    name?: string;
    birthdate?: string | null;
    likes?: string | string[] | null;
    stressors_or_milestones?: string | string[] | null;
    notes?: string | null;
  };

  if (!body.id) {
    return NextResponse.json(
      { error: "Family member id is required" },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) {
    updates.name = body.name.trim();
  }
  if (body.birthdate !== undefined) {
    updates.birthdate = body.birthdate || null;
  }
  if (body.likes !== undefined) {
    updates.likes = body.likes;
  }
  if (body.stressors_or_milestones !== undefined) {
    updates.stressors_or_milestones = body.stressors_or_milestones;
  }
  if (body.notes !== undefined) {
    updates.notes = body.notes;
  }

  const { data, error } = await supabase
    .from("family_members")
    .update(updates)
    .eq("id", body.id)
    .eq("user_id", user.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ member: data });
}
