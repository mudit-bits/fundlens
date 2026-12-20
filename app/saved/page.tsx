import type { Metadata } from "next";
import { Suspense } from "react";
import { SavedList } from "@/components/saved/saved-list";
import { SavedSkeleton } from "@/components/saved/saved-skeleton";
import { getFundSummaries, getPublicContacts } from "@/lib/funds";

export const metadata: Metadata = {
  title: "Saved investors",
};

export default function SavedPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4 md:px-6 md:py-5">
      <h1 className="text-xl font-semibold tracking-tight">Saved investors</h1>
      <Suspense fallback={<SavedSkeleton />}>
        <SavedData />
      </Suspense>
    </div>
  );
}

async function SavedData() {
  const [funds, contacts] = await Promise.all([getFundSummaries(), getPublicContacts()]);
  // The saved list itself lives in the browser; it picks its funds from these.
  return <SavedList funds={funds} contacts={contacts} />;
}
