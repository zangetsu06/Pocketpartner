import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { DropBoxClient } from "@/components/DropBoxClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Drop Box",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function DropBoxPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const cleanToken = token?.trim();

  if (!cleanToken) {
    notFound();
  }

  let valid = false;
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("profiles")
      .select("id")
      .eq("dropbox_token", cleanToken)
      .maybeSingle();
    valid = Boolean(data?.id);
  } catch {
    valid = false;
  }

  if (!valid) {
    notFound();
  }

  return <DropBoxClient token={cleanToken} />;
}
