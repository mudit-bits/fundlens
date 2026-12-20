import type { Metadata } from "next";
import { Suspense } from "react";
import { DiscoverSkeleton } from "@/components/discover/discover-skeleton";
import { DiscoverView } from "@/components/discover/discover-view";

export const metadata: Metadata = {
  title: "Discover",
};

export default function DiscoverPage({ searchParams }: PageProps<"/">) {
  // searchParams is only known at request time, so it is read inside Suspense.
  return (
    <Suspense fallback={<DiscoverSkeleton />}>
      <DiscoverView searchParams={searchParams} />
    </Suspense>
  );
}
