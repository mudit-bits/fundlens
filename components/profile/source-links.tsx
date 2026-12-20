import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { hostname } from "@/lib/profile";

/** "example.com/path", short enough to read. */
export function shortUrl(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname === "/" ? "" : u.pathname.replace(/\/$/, "");
    return `${hostname(url)}${path}`;
  } catch {
    return url;
  }
}

export function SourceLink({ url, children }: { url: string; children?: ReactNode }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex max-w-full items-center gap-0.5 text-muted-foreground hover:text-brand hover:underline"
    >
      <span className="truncate">{children ?? shortUrl(url)}</span>
      <ExternalLink aria-hidden className="size-3 shrink-0" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

/** "Source: a.com/x, b.com/y" under a section. */
export function SourceLinks({ urls }: { urls: string[] }) {
  if (urls.length === 0) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
      <span>{urls.length === 1 ? "Source:" : "Sources:"}</span>
      {urls.map((url) => (
        <SourceLink key={url} url={url} />
      ))}
    </p>
  );
}
