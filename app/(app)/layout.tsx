import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BottomNav } from "@/components/BottomNav";
import { QuickCaptureFab } from "@/components/QuickCaptureFab";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    redirect("/login");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <ServiceWorkerRegistrar />
      <main className="mx-auto w-full max-w-lg px-4 pt-6 pb-32">
        {children}
      </main>
      <QuickCaptureFab />
      <BottomNav />
    </div>
  );
}
