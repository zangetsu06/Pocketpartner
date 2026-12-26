import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const nextToken = crypto.randomBytes(24).toString("base64url");

  const { data, error } = await supabase
    .from("profiles")
    .update({ dropbox_token: nextToken })
    .eq("id", user.id)
    .select("dropbox_token")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ dropbox_token: data.dropbox_token });
}
