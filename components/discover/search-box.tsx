"use client";

import { useEffect, useRef } from "react";
import { Loader2, Search } from "lucide-react";
import type { DiscoverState } from "@/lib/discover";
import { useDiscoverNavigation } from "./use-discover-navigation";

/** Search by fund name, former name or portfolio company. Updates the URL as you type. */
export function SearchBox({ state }: { state: DiscoverState }) {
  const { update, pending } = useDiscoverNavigation(state);
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Follow outside changes (e.g. "Clear all") unless the user is typing.
  useEffect(() => {
    const input = inputRef.current;
    if (input && document.activeElement !== input && input.value !== state.q) input.value = state.q;
  }, [state.q]);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="relative w-full max-w-md">
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        ref={inputRef}
        type="search"
        defaultValue={state.q}
        maxLength={100}
        aria-label="Search funds, former names or portfolio companies"
        placeholder="Search funds, former names, portfolio companies"
        className="h-8 w-full rounded-md border bg-background pr-8 pl-8 text-[13px] outline-none placeholder:text-muted-foreground focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-ring/40"
        onChange={(event) => {
          const value = event.target.value.trim();
          clearTimeout(timer.current);
          timer.current = setTimeout(() => {
            if (value !== state.q) update({ q: value });
          }, 250);
        }}
      />
      {pending ? (
        <Loader2 aria-label="Updating results" className="absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 animate-spin text-muted-foreground" />
      ) : null}
    </div>
  );
}
