import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { MatchView } from "@/components/match/match-view";
import { aiEnabled } from "@/lib/match-ai";

export const metadata: Metadata = {
  title: "Find my investors",
};

export default function MatchPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4 md:px-6 md:py-5">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">Find my investors</h1>
        <p className="text-sm text-muted-foreground">
          Describe your startup to see which funds in our database fit, why, and what is unknown.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <MatchForm />
      </Suspense>
    </div>
  );
}

async function MatchForm() {
  // Read at request time, so the privacy notice matches the server's setting.
  await connection();
  return <MatchView aiEnabled={aiEnabled()} />;
}
