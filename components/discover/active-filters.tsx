import Link from "next/link";
import { X } from "lucide-react";
import { formatRange } from "@/lib/currency";
import { activeFilterCount, EMPTY_STATE, hasTicketFilter, toQueryString, type DiscoverState } from "@/lib/discover";
import { FUND_TYPE_LABELS, GEOGRAPHY_LABELS, SECTOR_LABELS, STAGE_LABELS } from "@/lib/taxonomy";

type Chip = { label: string; next: DiscoverState };

/** Removable chips for every active filter. Plain links, so they work without JavaScript. */
export function ActiveFilters({ state }: { state: DiscoverState }) {
  if (activeFilterCount(state) === 0 && !state.q) return null;
  const base = { ...state, page: 1 };
  const chips: Chip[] = [];

  if (state.q) chips.push({ label: `“${state.q}”`, next: { ...base, q: "" } });
  for (const v of state.sector) chips.push({ label: SECTOR_LABELS[v], next: { ...base, sector: state.sector.filter((x) => x !== v) } });
  for (const v of state.stage) chips.push({ label: STAGE_LABELS[v], next: { ...base, stage: state.stage.filter((x) => x !== v) } });
  for (const v of state.geo) chips.push({ label: GEOGRAPHY_LABELS[v], next: { ...base, geo: state.geo.filter((x) => x !== v) } });
  for (const v of state.type) chips.push({ label: FUND_TYPE_LABELS[v], next: { ...base, type: state.type.filter((x) => x !== v) } });
  if (hasTicketFilter(state)) {
    chips.push({ label: `Ticket ${formatRange(state.tmin, state.tmax, state.cur)}`, next: { ...base, tmin: null, tmax: null } });
  }
  if (state.disclosed) chips.push({ label: "Disclosed tickets only", next: { ...base, disclosed: false } });

  return (
    <ul aria-label="Active filters" className="flex flex-wrap items-center gap-1.5">
      {chips.map((chip) => (
        <li key={chip.label}>
          <Link
            href={`/${toQueryString(chip.next)}`}
            scroll={false}
            replace
            aria-label={`Remove ${chip.label}`}
            className="inline-flex h-6 items-center gap-1 rounded-sm border border-brand/30 bg-brand-soft pr-1 pl-2 text-xs text-brand hover:border-brand/60"
          >
            {chip.label}
            <X aria-hidden className="size-3" />
          </Link>
        </li>
      ))}
      <li>
        <Link
          href={`/${toQueryString({ ...EMPTY_STATE, sort: state.sort })}`}
          scroll={false}
          replace
          className="px-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
        >
          Clear all
        </Link>
      </li>
    </ul>
  );
}
