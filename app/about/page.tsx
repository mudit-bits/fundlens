import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "About",
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 text-sm leading-relaxed md:px-6 md:py-5">
      <h1 className="text-xl font-semibold tracking-tight">About FundLens</h1>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">What this is</h2>
        <p>
          FundLens helps founders find Indian venture capital funds. Every fact about a fund links to the public
          source it came from, such as the fund&apos;s own website or a news report. Unknown details are left blank
          rather than guessed.
        </p>
        <p>
          Match scores are an approximate ranking of fit based on our database, not a probability of investment.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">Contact details and the website scanner</h2>
        <p>
          The &ldquo;Scan website for contacts&rdquo; button reads up to eight pages of a fund&apos;s own website and
          collects email addresses the fund lists there publicly. It respects robots.txt, identifies itself as
          FundLensBot, and does not log in, get past bot checks, decode hidden addresses, visit LinkedIn or guess
          addresses.
        </p>
        <p>
          General inboxes (such as info@ or investments@) are shown. Addresses that belong to a named person are
          stored privately and not shown. All addresses are marked unverified: finding an address does not prove it
          works.
        </p>
      </section>

      <section className="space-y-2" id="removal" data-testid="removal">
        <h2 className="text-base font-semibold">Request removal of contact details</h2>
        <Suspense fallback={<Skeleton className="h-10 w-full" />}>
          <RemovalRequest />
        </Suspense>
      </section>
    </div>
  );
}

async function RemovalRequest() {
  // Read at request time, so the address can be changed without a rebuild.
  await connection();
  const email = process.env.REMOVAL_REQUEST_EMAIL?.trim();
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return (
      <p className="text-muted-foreground">
        Removal requests are not set up yet. Please check back soon.
      </p>
    );
  }
  const subject = encodeURIComponent("FundLens: remove contact details");
  const body = encodeURIComponent("Fund name:\nEmail address to remove:\nHow you are connected to it:\n");
  return (
    <>
      <p>
        If an email address of yours, or of your fund, appears on FundLens and you want it removed, email{" "}
        <a className="font-medium text-brand underline" href={`mailto:${email}?subject=${subject}&body=${body}`}>
          {email}
        </a>{" "}
        with the fund name and the address. We remove it and stop showing it, usually within a few days.
      </p>
    </>
  );
}
