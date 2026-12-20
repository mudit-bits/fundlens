import { Skeleton } from "@/components/ui/skeleton";

export function SavedSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading saved investors" className="space-y-3">
      <Skeleton className="h-4 w-40" />
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-24 w-full" />
      ))}
    </div>
  );
}
