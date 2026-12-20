"use client";

import Link from "next/link";
import { BookmarkX, ExternalLink, Info, Trash2 } from "lucide-react";
import { formatRange } from "@/lib/currency";
import type { FundSummary } from "@/lib/discover";
import type { PublicContact } from "@/lib/funds";
import { formatDate, hostname } from "@/lib/profile";
import { CURRENCIES, FUND_TYPE_LABELS, type Currency } from "@/lib/taxonomy";
import { StateMessage } from "@/components/state-message";
import { Button, buttonVariants } from "@/components/ui/button";
import { CopyButton } from "@/components/profile/copy-button";
import { SavedSkeleton } from "./saved-skeleton";
import { useSavedFunds } from "./use-saved-funds";

const CONTACT_TYPES: Record<string, string> = { generic: "General inbox", professional: "Person" };
const STATUSES: Record<string, string> = {
  unverified: "Unverified",
  deliverability_checked: "Deliverability checked",
  confirmed: "Confirmed",
};

export function SavedList({ funds, contacts }: { funds: FundSummary[]; contacts: Record<string, PublicContact[]> }) {
  const { items, persistent, remove } = useSavedFunds();

  // Before the browser has read storage.
  if (items === null) return <SavedSkeleton />;

  const bySlug = new Map(funds.map((fund) => [fund.slug, fund]));

  return (
    <div className="space-y-3">
      {!persistent ? (
        <p role="status" className="flex items-start gap-2 rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
          <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          This browser does not allow saving data, so your saved investors will be lost when you close this tab.
        </p>
      ) : null}

      {items.length === 0 ? (
        <StateMessage
          icon={BookmarkX}
          title="No saved investors yet"
          description="Use the bookmark button on any fund to keep it here. Saved investors stay in this browser."
          action={
            <Link href="/" className={buttonVariants({ variant: "outline", size: "sm" })}>
              Browse funds
            </Link>
          }
        />
      ) : (
        <>
          <p className="text-xs text-muted-foreground" data-testid="saved-summary">
            {items.length} saved {items.length === 1 ? "investor" : "investors"}, newest first. Stored in this browser only.
          </p>
          <ul className="space-y-2">
            {items.map((entry) => {
              const fund = bySlug.get(entry.slug);
              const saved = formatDate(entry.savedAt);
              if (!fund) {
                return (
                  <li key={entry.slug} data-testid="saved-item" data-missing className="flex items-center gap-3 rounded-md border border-dashed p-3 text-[13px]">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-muted-foreground">No longer available</p>
                      <p className="truncate text-xs text-muted-foreground">
                        “{entry.slug}” is not in the database any more{saved ? ` · saved ${saved}` : ""}.
                      </p>
                    </div>
                    <RemoveButton name={entry.slug} onRemove={() => remove(entry.slug)} />
                  </li>
                );
              }
              const fundContacts = contacts[fund.slug] ?? [];
              return (
                <li key={entry.slug} data-testid="saved-item" className="space-y-2 rounded-md border p-3 text-[13px]">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <Link href={`/funds/${fund.slug}`} data-testid="saved-name" className="font-medium hover:text-brand hover:underline">
                        {fund.name}
                      </Link>
                      <p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                        {fund.fund_type ? <span>{(FUND_TYPE_LABELS as Record<string, string>)[fund.fund_type] ?? fund.fund_type}</span> : null}
                        {fund.location ? <span>{fund.location}</span> : null}
                        <span className="font-mono tabular-nums">{ticketLabel(fund)}</span>
                        {fund.website ? (
                          <a href={fund.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 hover:text-brand hover:underline">
                            {hostname(fund.website)}
                            <ExternalLink aria-hidden className="size-3" />
                            <span className="sr-only">(opens in a new tab)</span>
                          </a>
                        ) : null}
                        {saved ? <span>Saved {saved}</span> : null}
                      </p>
                    </div>
                    <RemoveButton name={fund.name} onRemove={() => remove(fund.slug)} />
                  </div>

                  {fundContacts.length > 0 ? (
                    <div className="space-y-1 border-t pt-2">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Public contacts</p>
                        <CopyButton text={fundContacts.map((c) => c.email).join("\n")} label={`all contacts for ${fund.name}`}>
                          Copy all
                        </CopyButton>
                      </div>
                      <ul>
                        {fundContacts.map((contact) => (
                          <li key={contact.email} className="flex flex-wrap items-center gap-x-3 text-xs">
                            <span className="flex items-center gap-1 font-mono">
                              {contact.email}
                              <CopyButton text={contact.email} label={contact.email} />
                            </span>
                            <span className="text-muted-foreground">
                              {CONTACT_TYPES[contact.contactType] ?? contact.contactType} · {STATUSES[contact.verificationStatus] ?? contact.verificationStatus}
                            </span>
                            <a href={contact.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-brand hover:underline">
                              source
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="border-t pt-2 text-xs text-muted-foreground">No public contact details yet.</p>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

function RemoveButton({ name, onRemove }: { name: string; onRemove: () => void }) {
  return (
    <Button variant="ghost" size="sm" onClick={onRemove} aria-label={`Remove ${name} from saved investors`} className="shrink-0 text-xs text-muted-foreground">
      <Trash2 aria-hidden />
      Remove
    </Button>
  );
}

function ticketLabel(fund: FundSummary): string {
  const currency = (CURRENCIES as readonly string[]).includes(fund.ticket_currency ?? "") ? (fund.ticket_currency as Currency) : null;
  if (!currency || (fund.ticket_min === null && fund.ticket_max === null)) return "Ticket not disclosed";
  return `${formatRange(fund.ticket_min, fund.ticket_max, currency)}${fund.ticket_is_estimate ? " (est.)" : ""}`;
}
