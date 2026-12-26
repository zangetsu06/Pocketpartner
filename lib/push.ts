import webpush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PushSubscriptionRow } from "@/types/database";

let vapidConfigured = false;

function ensureVapidConfigured() {
  if (vapidConfigured) return;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject =
    process.env.VAPID_SUBJECT || "mailto:owner@pocketpartner.local";

  if (!publicKey || !privateKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_VAPID_PUBLIC_KEY or VAPID_PRIVATE_KEY environment variables."
    );
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);
  vapidConfigured = true;
}

function clampDiscreet(text: string, maxLength: number): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

export interface DiscreetPushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export interface PushDispatchResult {
  sent: number;
  failed: number;
  pruned: number;
}

/**
 * Sends a discreet Web Push notification to all active subscriptions for a user,
 * enforcing lock-screen length limits (< 40 char title, < 95 char body) and
 * pruning any 410 Gone / 404 subscriptions automatically.
 */
export async function sendPushToUser(
  supabase: SupabaseClient,
  userId: string,
  payload: DiscreetPushPayload
): Promise<PushDispatchResult> {
  ensureVapidConfigured();

  const { data: rows, error } = await supabase
    .from("push_subscriptions")
    .select("*")
    .eq("user_id", userId);

  if (error) {
    throw new Error(error.message);
  }

  const subscriptions = (rows as PushSubscriptionRow[] | null) ?? [];
  if (subscriptions.length === 0) {
    return { sent: 0, failed: 0, pruned: 0 };
  }

  const safePayload = JSON.stringify({
    title: clampDiscreet(payload.title || "PocketPartner", 39),
    body: clampDiscreet(payload.body || "Your brief is ready.", 94),
    url: payload.url || "/",
    tag: payload.tag || "pocketpartner-ping",
  });

  let sent = 0;
  let failed = 0;
  let pruned = 0;

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          safePayload,
          { TTL: 60 * 60 }
        );
        sent += 1;
      } catch (err) {
        const statusCode =
          typeof err === "object" &&
          err !== null &&
          "statusCode" in err &&
          typeof (err as { statusCode?: unknown }).statusCode === "number"
            ? (err as { statusCode: number }).statusCode
            : 0;

        if (statusCode === 410 || statusCode === 404) {
          await supabase
            .from("push_subscriptions")
            .delete()
            .eq("id", sub.id);
          pruned += 1;
        } else {
          failed += 1;
        }
      }
    })
  );

  return { sent, failed, pruned };
}
