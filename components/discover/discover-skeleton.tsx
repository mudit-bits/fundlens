import { Skeleton } from "@/components/ui/skeleton";

export function DiscoverSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading funds">
      <div className="flex h-12 items-center gap-3 border-b px-4 md:px-6">
        <Skeleton className="h-8 w-full max-w-md" />
        <Skeleton className="ml-auto h-4 w-16" />
      </div>
      <div className="space-y-3 p-4 md:px-6">
        <div className="flex gap-1.5">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-7 w-20" />
          ))}
        </div>
        <Skeleton className="h-4 w-48" />
        <div className="divide-y rounded-md border">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="flex gap-4 p-3">
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-3/4" />
              </div>
              <Skeleton className="hidden h-4 w-32 md:block" />
              <Skeleton className="hidden h-4 w-24 md:block" />
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
