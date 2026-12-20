import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { formatRange } from "@/lib/currency";
import { hasTicketFilter, searchMatch, ticketIn, type DiscoverState, type FundSummary } from "@/lib/discover";
import {
  CURRENCIES,
  FUND_TYPE_LABELS,
  SECTOR_LABELS,
  STAGE_LABELS,
  type Currency,
  type FundType,
  type Sector,
  type Stage,
} from "@/lib/taxonomy";
import { cn } from "@/lib/utils";
import { BookmarkButton } from "@/components/saved/bookmark-button";

const MAX_TAGS = 3;

/** Desktop table and mobile cards for the same page of results. */
export function FundResults({ funds, state }: { funds: FundSummary[]; state: DiscoverState }) {
  return (
    <>
      <div className="hidden overflow-x-auto rounded-md border md:block">
        <table className="w-full table-fixed text-left text-[13px]">
          <caption className="sr-only">Funds matching your search and filters</caption>
          <colgroup>
            <col className="w-[33%]" />
            <col className="w-[22%]" />
            <col className="w-[15%]" />
            <col className="w-[11%]" />
            <col className="w-[15%]" />
            <col className="w-12" />
          </colgroup>
          <thead className="bg-muted/50 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            <tr className="border-b">
              <th scope="col" className="px-3 py-2 font-medium">Fund</th>
              <th scope="col" className="px-3 py-2 font-medium">Sectors</th>
              <th scope="col" className="px-3 py-2 font-medium">Stages</th>
              <th scope="col" className="px-3 py-2 font-medium">Location</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Ticket</th>
              <th scope="col" className="px-1 py-2"><span className="sr-only">Save</span></th>
            </tr>
          </thead>
          <tbody>
            {funds.map((fund) => (
              <tr key={fund.slug} data-testid="fund-row" className="border-b align-top last:border-0 hover:bg-muted/30">
                <td className="px-3 py-2.5">
                  <FundIdentity fund={fund} state={state} />
                </td>
                <td className="px-3 py-2.5">
                  <Tags values={fund.sectors} selected={state.sector} labels={SECTOR_LABELS} />
                </td>
                <td className="px-3 py-2.5">
                  <Stages fund={fund} state={state} />
                </td>
                <td className="px-3 py-2.5 text-muted-foreground">
                  {fund.location ? <span className="line-clamp-3" title={fund.location}>{fund.location}</span> : <Unknown />}
                </td>
                <td className="px-3 py-2.5 text-right">
                  <Ticket fund={fund} state={state} />
                </td>
                <td className="px-1 py-1.5 text-right">
                  <BookmarkButton slug={fund.slug} name={fund.name} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="divide-y rounded-md border md:hidden">
        {funds.map((fund) => (
          <li key={fund.slug} data-testid="fund-card" className="space-y-2 p-3">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <FundIdentity fund={fund} state={state} />
              </div>
              <BookmarkButton slug={fund.slug} name={fund.name} />
            </div>
            <Tags values={fund.sectors} selected={state.sector} labels={SECTOR_LABELS} />
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
              <dt className="text-muted-foreground">Stages</dt>
              <dd><Stages fund={fund} state={state} /></dd>
              <dt className="text-muted-foreground">Location</dt>
              <dd>{fund.location ?? <Unknown />}</dd>
              <dt className="text-muted-foreground">Ticket</dt>
              <dd><Ticket fund={fund} state={state} /></dd>
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}

function FundIdentity({ fund, state }: { fund: FundSummary; state: DiscoverState }) {
  const match = searchMatch(fund, state.q);
  const type = fund.fund_type ? FUND_TYPE_LABELS[fund.fund_type as FundType] : null;

  return (
    <div className="min-w-0 space-y-0.5">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <Link
          href={`/funds/${fund.slug}`}
          data-testid="fund-name"
          className="font-medium text-foreground underline-offset-2 hover:text-brand hover:underline"
        >
          {fund.name}
        </Link>
        {type ? <span className="text-[11px] text-muted-foreground">{type}</span> : null}
        {fund.website ? (
          <a
            href={fund.website}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground hover:text-brand hover:underline"
          >
            {hostname(fund.website)}
            <ExternalLink aria-hidden className="size-3" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        ) : null}
      </div>
      {match?.kind === "alias" ? (
        <p className="text-xs text-brand">Formerly {match.value}</p>
      ) : match?.kind === "portfolio" ? (
        <p className="text-xs text-brand">Portfolio: {match.value}</p>
      ) : null}
      {fund.description ? (
        <p className="line-clamp-2 text-xs leading-snug text-muted-foreground">{fund.description}</p>
      ) : null}
    </div>
  );
}

function Tags({
  values,
  selected,
  labels,
}: {
  values: string[] | null;
  selected: readonly string[];
  labels: Record<Sector, string>;
}) {
  if (!values || values.length === 0) return <Unknown />;
  // Selected values first so a match is always visible.
  const ordered = [...values].sort((a, b) => Number(selected.includes(b)) - Number(selected.includes(a)));
  const shown = ordered.slice(0, MAX_TAGS);
  const hidden = ordered.slice(MAX_TAGS);

  return (
    <ul className="flex flex-wrap gap-1">
      {shown.map((value) => (
        <li
          key={value}
          className={cn(
            "rounded-sm border px-1.5 text-[11px] leading-[18px]",
            selected.includes(value) ? "border-brand/40 bg-brand-soft text-brand" : "text-muted-foreground",
          )}
        >
          {labels[value as Sector] ?? value}
        </li>
      ))}
      {hidden.length > 0 ? (
        <li
          className="px-1 text-[11px] leading-[18px] text-muted-foreground"
          title={hidden.map((v) => labels[v as Sector] ?? v).join(", ")}
        >
          +{hidden.length}
        </li>
      ) : null}
    </ul>
  );
}

function Stages({ fund, state }: { fund: FundSummary; state: DiscoverState }) {
  if (!fund.stages || fund.stages.length === 0) return <Unknown />;
  return (
    <span className="text-xs">
      {fund.stages.map((stage, i) => (
        <span key={stage}>
          {i > 0 ? <span className="text-muted-foreground"> · </span> : null}
          <span className={state.stage.includes(stage as Stage) ? "font-medium text-brand" : undefined}>
            {STAGE_LABELS[stage as Stage] ?? stage}
          </span>
        </span>
      ))}
    </span>
  );
}

function Ticket({ fund, state }: { fund: FundSummary; state: DiscoverState }) {
  const currency = (CURRENCIES as readonly string[]).includes(fund.ticket_currency ?? "")
    ? (fund.ticket_currency as Currency)
    : null;
  if (currency === null || (fund.ticket_min === null && fund.ticket_max === null)) {
    return <span data-testid="ticket" className="text-xs text-muted-foreground italic">Not disclosed</span>;
  }

  // When the user filters in the other currency, also show the converted range.
  const converted = hasTicketFilter(state) && state.cur !== currency ? ticketIn(fund, state.cur) : null;

  return (
    <span data-testid="ticket" className="inline-flex flex-col font-mono text-xs tabular-nums md:items-end">
      <span>
        {formatRange(fund.ticket_min, fund.ticket_max, currency)}
        {fund.ticket_is_estimate ? (
          <abbr title="Estimate" className="ml-1 font-sans text-[10px] text-muted-foreground no-underline">
            est.
          </abbr>
        ) : null}
      </span>
      {converted ? (
        <span className="text-[11px] text-muted-foreground" title="Approximate conversion">
          ≈ {formatRange(converted.min, converted.max, state.cur)}
        </span>
      ) : null}
    </span>
  );
}

function Unknown() {
  return <span className="text-xs text-muted-foreground/60">—</span>;
}

function hostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
