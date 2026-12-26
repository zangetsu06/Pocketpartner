"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sun, MessageSquare, Bookmark, Users } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Today", icon: Sun },
  { href: "/debrief", label: "Debrief", icon: MessageSquare },
  { href: "/vault", label: "Vault", icon: Bookmark },
  { href: "/family", label: "Family", icon: Users },
] as const;

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-surface/95 backdrop-blur-md pb-safe"
    >
      <div className="mx-auto grid max-w-lg grid-cols-4 px-2 pt-2">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition-colors ${
                active ? "text-ink" : "text-muted hover:text-ink"
              }`}
            >
              <Icon
                className={`h-5 w-5 transition-colors ${
                  active ? "text-terracotta" : "text-muted"
                }`}
                strokeWidth={active ? 2 : 1.65}
              />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
