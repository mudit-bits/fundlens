"use client";

import { useState, type ComponentProps } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { INPUT_UNIT } from "@/lib/currency";
import { activeFilterCount, hasTicketFilter, type DiscoverState, type SortOrder } from "@/lib/discover";
import {
  CURRENCIES,
  FUND_TYPE_LABELS,
  FUND_TYPES,
  GEOGRAPHIES,
  GEOGRAPHY_LABELS,
  SECTOR_LABELS,
  SECTORS,
  STAGE_LABELS,
  STAGES,
  type Currency,
} from "@/lib/taxonomy";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetClose, SheetContent, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useDiscoverNavigation } from "./use-discover-navigation";

type ListKey = "sector" | "stage" | "geo" | "type";

const LIST_FILTERS: { key: ListKey; label: string; options: readonly string[]; labels: Record<string, string> }[] = [
  { key: "sector", label: "Sector", options: SECTORS, labels: SECTOR_LABELS },
  { key: "stage", label: "Stage", options: STAGES, labels: STAGE_LABELS },
  { key: "geo", label: "Geography", options: GEOGRAPHIES, labels: GEOGRAPHY_LABELS },
  { key: "type", label: "Fund type", options: FUND_TYPES, labels: FUND_TYPE_LABELS },
];

type Update = (patch: Partial<DiscoverState>) => void;

export function FilterBar({ state, total }: { state: DiscoverState; total: number }) {
  const { update, pending } = useDiscoverNavigation(state);
  const count = activeFilterCount(state);

  return (
    <div className="flex flex-wrap items-center gap-1.5" data-pending={pending || undefined}>
      {/* Desktop: one popover per filter */}
      <div className="hidden flex-wrap items-center gap-1.5 md:flex">
        {LIST_FILTERS.map((filter) => {
          const selected = state[filter.key];
          return (
            <Popover key={filter.key}>
              <PopoverTrigger render={<FilterButton active={selected.length > 0} />}>
                {filter.label}
                {selected.length > 0 ? <Count value={selected.length} /> : null}
                <ChevronDown aria-hidden className="size-3.5 opacity-60" />
              </PopoverTrigger>
              <PopoverContent align="start" className="w-56 gap-0 p-1">
                <OptionList filter={filter} state={state} update={update} />
              </PopoverContent>
            </Popover>
          );
        })}
        <Popover>
          <PopoverTrigger render={<FilterButton active={hasTicketFilter(state)} />}>
            Ticket size
            {hasTicketFilter(state) ? <Count value={1} /> : null}
            <ChevronDown aria-hidden className="size-3.5 opacity-60" />
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72">
            <TicketForm key={`${state.tmin}-${state.tmax}-${state.cur}`} state={state} update={update} />
          </PopoverContent>
        </Popover>
        <DisclosedToggle state={state} update={update} />
      </div>

      {/* Mobile: everything in one panel */}
      <Sheet>
        <SheetTrigger render={<FilterButton active={count > 0} className="md:hidden" />}>
          <SlidersHorizontal aria-hidden className="size-3.5" />
          Filters
          {count > 0 ? <Count value={count} /> : null}
        </SheetTrigger>
        <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-sm">
          <SheetHeader className="border-b">
            <SheetTitle>Filters</SheetTitle>
          </SheetHeader>
          <div className="flex-1 space-y-5 overflow-y-auto p-4">
            {LIST_FILTERS.map((filter) => (
              <section key={filter.key} aria-label={filter.label}>
                <h3 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">{filter.label}</h3>
                <OptionList filter={filter} state={state} update={update} columns />
              </section>
            ))}
            <section aria-label="Ticket size">
              <h3 className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Ticket size</h3>
              <TicketForm key={`${state.tmin}-${state.tmax}-${state.cur}`} state={state} update={update} />
            </section>
            <DisclosedToggle state={state} update={update} />
          </div>
          <SheetFooter className="flex-row border-t">
            <Button variant="outline" className="flex-1" disabled={count === 0} onClick={() => update(clearedFilters)}>
              Clear filters
            </Button>
            <SheetCloseButton total={total} pending={pending} />
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <label className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
        Sort
        <select
          aria-label="Sort results"
          value={state.sort ?? "default"}
          onChange={(event) => {
            const value = event.target.value;
            update({ sort: value === "default" ? null : (value as SortOrder) });
          }}
          className="h-7 rounded-md border bg-background px-1.5 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          <option value="default">Default</option>
          <option value="relevance">Relevance</option>
          <option value="name">Name (A–Z)</option>
        </select>
      </label>
    </div>
  );
}

const clearedFilters: Partial<DiscoverState> = {
  sector: [],
  stage: [],
  geo: [],
  type: [],
  tmin: null,
  tmax: null,
  disclosed: false,
};

function SheetCloseButton({ total, pending }: { total: number; pending: boolean }) {
  return (
    <SheetClose render={<Button className="flex-1" />}>
      {pending ? "Updating…" : `Show ${total} ${total === 1 ? "fund" : "funds"}`}
    </SheetClose>
  );
}

function FilterButton({ active, className, ...props }: ComponentProps<"button"> & { active: boolean }) {
  return (
    <Button
      variant="outline"
      size="sm"
      {...props}
      className={cn(
        "h-7 gap-1 px-2 text-xs font-normal",
        active && "border-brand/40 bg-brand-soft text-brand hover:bg-brand-soft hover:text-brand",
        className,
      )}
    />
  );
}

function Count({ value }: { value: number }) {
  return (
    <span className="rounded-sm bg-brand px-1 font-mono text-[10px] leading-4 text-white tabular-nums">{value}</span>
  );
}

function OptionList({
  filter,
  state,
  update,
  columns = false,
}: {
  filter: (typeof LIST_FILTERS)[number];
  state: DiscoverState;
  update: Update;
  columns?: boolean;
}) {
  const selected: readonly string[] = state[filter.key];

  function toggle(option: string, checked: boolean) {
    const next = checked ? [...selected, option] : selected.filter((v) => v !== option);
    // Keep taxonomy order.
    update({ [filter.key]: filter.options.filter((o) => next.includes(o)) });
  }

  return (
    <div className={cn("grid", columns && "grid-cols-2 gap-x-2")}>
      {filter.options.map((option) => (
        <label
          key={option}
          className="flex h-8 cursor-pointer items-center gap-2 rounded-sm px-2 text-[13px] hover:bg-muted"
        >
          <Checkbox
            checked={selected.includes(option)}
            onCheckedChange={(checked) => toggle(option, checked)}
          />
          {filter.labels[option]}
        </label>
      ))}
    </div>
  );
}

function DisclosedToggle({ state, update }: { state: DiscoverState; update: Update }) {
  return (
    <label className="flex h-7 cursor-pointer items-center gap-2 rounded-md px-1.5 text-xs text-muted-foreground hover:text-foreground">
      <Checkbox checked={state.disclosed} onCheckedChange={(checked) => update({ disclosed: checked })} />
      Hide undisclosed tickets
    </label>
  );
}

/** Ticket range in crore (INR) or million (USD). Applied with a button, not on each keystroke. */
function TicketForm({ state, update }: { state: DiscoverState; update: Update }) {
  const [currency, setCurrency] = useState<Currency>(state.cur);
  const unit = INPUT_UNIT[state.cur].size;
  const [min, setMin] = useState(state.tmin === null ? "" : String(state.tmin / unit));
  const [max, setMax] = useState(state.tmax === null ? "" : String(state.tmax / unit));
  const [error, setError] = useState<string | null>(null);

  function apply() {
    const size = INPUT_UNIT[currency].size;
    const read = (text: string) => (text.trim() === "" ? null : Number(text));
    const lo = read(min);
    const hi = read(max);
    if ((lo !== null && !(lo >= 0)) || (hi !== null && !(hi >= 0))) return setError("Enter positive numbers.");
    if (lo !== null && hi !== null && lo > hi) return setError("Minimum is above maximum.");
    setError(null);
    update({
      tmin: lo === null ? null : Math.round(lo * size),
      tmax: hi === null ? null : Math.round(hi * size),
      cur: currency,
    });
  }

  const inputClass =
    "h-8 w-full rounded-md border bg-background px-2 font-mono text-[13px] tabular-nums outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-ring/40";

  return (
    <form
      className="space-y-2.5"
      onSubmit={(event) => {
        event.preventDefault();
        apply();
      }}
    >
      <div className="flex rounded-md border p-0.5" role="radiogroup" aria-label="Currency">
        {CURRENCIES.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={currency === c}
            onClick={() => setCurrency(c)}
            className={cn(
              "h-6 flex-1 rounded-sm text-xs",
              currency === c ? "bg-brand-soft font-medium text-brand" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 text-xs text-muted-foreground">
          Min ({INPUT_UNIT[currency].label})
          <input inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} className={inputClass} placeholder="Any" aria-label="Minimum ticket" />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          Max ({INPUT_UNIT[currency].label})
          <input inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} className={inputClass} placeholder="Any" aria-label="Maximum ticket" />
        </label>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
      <p className="text-[11px] leading-snug text-muted-foreground">
        Funds match if their range overlaps yours. Other currencies are converted at one fixed rate (approximate).
      </p>
      <div className="flex gap-2">
        <Button type="submit" size="sm" className="flex-1">
          Apply
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!hasTicketFilter(state)}
          onClick={() => update({ tmin: null, tmax: null })}
        >
          Clear
        </Button>
      </div>
    </form>
  );
}
