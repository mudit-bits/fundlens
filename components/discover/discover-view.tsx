import Link from "next/link";
import { Database, SearchX } from "lucide-react";
import { INR_PER_USD, INR_PER_USD_DATE } from "@/lib/currency";
import { discover, hasTicketFilter, PAGE_SIZE, parseSearchParams, type RawSearchParams } from "@/lib/discover";
import { getFundSummaries } from "@/lib/funds";
import { StateMessage } from "@/components/state-message";
import { buttonVariants } from "@/components/ui/button";
import { ActiveFilters } from "./active-filters";
import { FilterBar } from "./filter-bar";
import { FundResults } from "./fund-results";
import { Pagination } from "./pagination";
import { SearchBox } from "./search-box";

export async function DiscoverView({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const state = parseSearchParams(await searchParams);
  const all = await getFundSummaries();
  const result = discover(all, state);
  const first = (result.page - 1) * PAGE_SIZE + 1;
  const last = first + result.funds.length - 1;

  return (
    <div>
      <header className="sticky top-12 z-10 flex h-12 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur md:top-0 md:px-6">
        <h1 className="sr-only">Discover funds</h1>
        <SearchBox state={state} />
        <p className="ml-auto shrink-0 text-xs text-muted-foreground">
          <span data-testid="fund-total" className="font-mono text-foreground tabular-nums">{result.allCount}</span>{" "}
          funds<span className="hidden sm:inline"> in database</span>
        </p>
      </header>

      <div className="space-y-3 p-4 md:px-6">
        <FilterBar state={state} total={result.total} />
        <ActiveFilters state={state} />

        {result.allCount === 0 ? (
          <StateMessage icon={Database} title="No funds yet" description="The database has no funds. Run the seed script to add them." />
        ) : (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <p role="status" data-testid="result-summary">
                {result.total === 0
                  ? "No matching funds"
                  : `Showing ${first}–${last} of ${result.total} ${result.total === 1 ? "fund" : "funds"}`}
                {result.total > 0 ? ` · sorted by ${result.sort === "name" ? "name" : "relevance"}` : null}
              </p>
              {result.missingDataCount > 0 ? (
                <p data-testid="missing-note">
                  {result.missingDataCount} {result.missingDataCount === 1 ? "fund is" : "funds are"} not shown because
                  {result.missingDataCount === 1 ? " it does" : " they do"} not state a value for a selected filter.
                </p>
              ) : null}
            </div>

            {result.total === 0 ? (
              <StateMessage
                icon={SearchX}
                title="No funds match"
                description="Try fewer filters or a different search."
                action={
                  <Link href="/" replace scroll={false} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    Clear search and filters
                  </Link>
                }
              />
            ) : (
              <FundResults funds={result.funds} state={state} />
            )}

            <Pagination state={state} page={result.page} pageCount={result.pageCount} />

            {hasTicketFilter(state) ? (
              <p className="text-[11px] text-muted-foreground">
                INR and USD are compared at ₹{INR_PER_USD} per US$ (FBIL reference rate, {INR_PER_USD_DATE}). Amounts
                marked ≈ are approximate.
              </p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
