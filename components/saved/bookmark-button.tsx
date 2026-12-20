"use client";

import { Bookmark } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useSavedFunds } from "./use-saved-funds";

/** Save / unsave a fund. Shown as not saved until the browser has read storage. */
export function BookmarkButton({ slug, name, showLabel = false }: { slug: string; name: string; showLabel?: boolean }) {
  const { items, isSaved, toggle } = useSavedFunds();
  const saved = isSaved(slug);

  return (
    <Button
      type="button"
      variant={showLabel ? "outline" : "ghost"}
      size={showLabel ? "sm" : "icon-sm"}
      aria-label={`Save ${name}`}
      aria-pressed={saved}
      title={saved ? "Remove from saved investors" : "Save investor"}
      data-ready={items !== null}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        toggle(slug);
      }}
      className={cn(saved && "text-brand", showLabel && saved && "border-brand/40 bg-brand-soft hover:bg-brand-soft")}
    >
      <Bookmark aria-hidden className={cn(saved && "fill-current")} />
      {showLabel ? <span aria-hidden>{saved ? "Saved" : "Save"}</span> : null}
    </Button>
  );
}
