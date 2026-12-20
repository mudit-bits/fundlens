"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toQueryString, type DiscoverState } from "@/lib/discover";

/**
 * Returns a function that changes the Discover filters by updating the URL.
 * Any change goes back to page 1. The server renders the new results.
 */
export function useDiscoverNavigation(state: DiscoverState) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function update(patch: Partial<DiscoverState>) {
    const next = { ...state, ...patch, page: patch.page ?? 1 };
    startTransition(() => {
      router.replace(`/${toQueryString(next)}`, { scroll: false });
    });
  }

  return { update, pending };
}
