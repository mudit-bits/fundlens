"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bookmark, Compass, Info, Target, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSavedFunds } from "@/components/saved/use-saved-funds";

type NavItem = { label: string; icon: LucideIcon; href?: string };

// Items without href arrive in later phases. They are shown, but are not links.
const NAV_ITEMS: NavItem[] = [
  { label: "Discover", icon: Compass, href: "/" },
  { label: "Find my investors", icon: Target, href: "/match" },
  { label: "Saved investors", icon: Bookmark, href: "/saved" },
  { label: "About", icon: Info, href: "/about" },
];

export function AppNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { items } = useSavedFunds();
  const savedCount = items?.length ?? 0;

  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {NAV_ITEMS.map(({ label, icon: Icon, href }) => {
        const rowClass = "flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px]";
        if (!href) {
          return (
            <span key={label} aria-disabled="true" className={cn(rowClass, "text-muted-foreground/70")}>
              <Icon aria-hidden className="size-4" />
              {label}
              <span className="ml-auto rounded-sm border px-1 text-[10px] font-medium uppercase tracking-wide">
                Soon
              </span>
            </span>
          );
        }
        const active = pathname === href || (href === "/" && pathname.startsWith("/funds/"));
        return (
          <Link
            key={label}
            href={href}
            onClick={onNavigate}
            aria-current={pathname === href ? "page" : active ? "true" : undefined}
            className={cn(
              rowClass,
              "outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon aria-hidden className={cn("size-4", active && "text-brand")} />
            {label}
            {href === "/saved" && savedCount > 0 ? (
              <span data-testid="saved-count" className="ml-auto font-mono text-[11px] text-muted-foreground tabular-nums">
                {savedCount}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
