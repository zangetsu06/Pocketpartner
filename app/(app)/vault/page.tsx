import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { VaultView } from "@/components/VaultView";
import type { LauraDrop, VaultItem } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function VaultPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [vaultRes, dropsRes] = await Promise.all([
    supabase
      .from("vault_items")
      .select("*")
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("laura_drops")
      .select("*")
      .eq("user_id", user.id)
      .in("status", ["pending", "surfaced"])
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const items = (vaultRes.data as VaultItem[] | null) ?? [];
  const drops = (dropsRes.data as LauraDrop[] | null) ?? [];

  return <VaultView initialItems={items} initialDrops={drops} />;
}
