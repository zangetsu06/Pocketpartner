import { redirect } from "next/navigation";
import { getRequestAuth } from "@/lib/supabase/request-auth";
import { VaultView } from "@/components/VaultView";
import type { LauraDrop, VaultItem } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function VaultPage() {
  const { supabase, userId } = await getRequestAuth();

  if (!userId) {
    redirect("/login");
  }

  const [vaultRes, dropsRes] = await Promise.all([
    supabase
      .from("vault_items")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("laura_drops")
      .select("*")
      .eq("user_id", userId)
      .in("status", ["pending", "surfaced"])
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const items = (vaultRes.data as VaultItem[] | null) ?? [];
  const drops = (dropsRes.data as LauraDrop[] | null) ?? [];

  return <VaultView initialItems={items} initialDrops={drops} />;
}
