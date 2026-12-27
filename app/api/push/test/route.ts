import { NextResponse } from "next/server";
import { getAuthenticatedClient } from "@/lib/supabase/server";
import { sendPushToUser } from "@/lib/push";

export async function POST() {
  const { supabase, userId } = await getAuthenticatedClient();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await sendPushToUser(supabase, userId, {
      title: "PocketPartner ready",
      body: "Quiet daily check-ins are active on this device.",
      url: "/",
      tag: "pocketpartner-test",
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to send test push notification.",
      },
      { status: 500 }
    );
  }
}
