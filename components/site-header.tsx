import Link from "next/link";
import { Landmark } from "lucide-react";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-12 max-w-6xl items-center gap-2 px-4">
        <Link href="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight">
          <Landmark aria-hidden className="size-4" />
          FundLens
        </Link>
        <span className="text-xs text-muted-foreground">Indian venture capital intelligence</span>
      </div>
    </header>
  );
}
