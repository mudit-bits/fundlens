import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toQueryString, type DiscoverState } from "@/lib/discover";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Pagination({ state, page, pageCount }: { state: DiscoverState; page: number; pageCount: number }) {
  if (pageCount <= 1) return null;
  const href = (p: number) => `/${toQueryString({ ...state, page: p })}`;
  const button = cn(buttonVariants({ variant: "outline", size: "sm" }), "h-7 text-xs");
  const disabled = "pointer-events-none opacity-50";

  return (
    <nav aria-label="Pagination" className="flex items-center justify-end gap-2">
      <Link href={href(page - 1)} aria-disabled={page <= 1} tabIndex={page <= 1 ? -1 : undefined} className={cn(button, page <= 1 && disabled)}>
        <ChevronLeft aria-hidden /> Previous
      </Link>
      <span className="font-mono text-xs text-muted-foreground tabular-nums">
        {page} / {pageCount}
      </span>
      <Link href={href(page + 1)} aria-disabled={page >= pageCount} tabIndex={page >= pageCount ? -1 : undefined} className={cn(button, page >= pageCount && disabled)}>
        Next <ChevronRight aria-hidden />
      </Link>
    </nav>
  );
}
