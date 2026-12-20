import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";
import type { FundProfile } from "@/lib/profile";
import { BookmarkButton } from "@/components/saved/bookmark-button";
import { CopyButton } from "./copy-button";
import { SourceLink, SourceLinks, shortUrl } from "./source-links";
import type { LastScan } from "@/lib/funds";
import { WebsiteScan } from "./website-scan";

export function FundProfileView({ profile, lastScan }: { profile: FundProfile; lastScan: LastScan | null }) {
  const { thesis, portfolio, team, contacts, sources } = profile;

  return (
    <article className="mx-auto max-w-6xl space-y-6 p-4 md:px-6 md:py-5">
      <Link href="/" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft aria-hidden className="size-3.5" />
        Discover
      </Link>

      {/* Overview */}
      <header className="space-y-3 border-b pb-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight">{profile.name}</h1>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
              {[
                profile.typeLabel,
                profile.location,
                profile.website ? (
                  <a
                    key="web"
                    href={profile.website.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 hover:text-brand hover:underline"
                  >
                    {profile.website.host}
                    <ExternalLink aria-hidden className="size-3" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                ) : null,
              ]
                .filter(Boolean)
                .map((item, i) => (
                  <span key={i} className="inline-flex items-center gap-2">
                    {i > 0 ? <span aria-hidden>·</span> : null}
                    {item}
                  </span>
                ))}
            </p>
            {profile.formerNames.length > 0 ? (
              <p className="text-[13px]">
                <span className="text-muted-foreground">Formerly </span>
                {profile.formerNames.join(", ")}
              </p>
            ) : null}
          </div>
          <div data-slot="profile-actions" className="flex items-center gap-2">
            <BookmarkButton slug={profile.slug} name={profile.name} showLabel />
          </div>
        </div>
        {profile.overview.description ? (
          <p className="max-w-3xl text-sm leading-relaxed">{profile.overview.description}</p>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <SourceLinks urls={profile.overview.sources} />
          {profile.verified ? (
            <p className="text-[11px] text-muted-foreground">Verified {profile.verified}</p>
          ) : null}
        </div>
      </header>

      <WebsiteScan slug={profile.slug} website={profile.website?.url ?? null} lastScan={lastScan} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          {thesis ? (
            <Section id="thesis" title="Investment thesis" footer={<SourceLinks urls={thesis.sources} />}>
              {thesis.text ? <p className="max-w-3xl text-sm leading-relaxed">{thesis.text}</p> : null}
              <dl className="grid gap-x-4 gap-y-2 text-[13px] sm:grid-cols-[120px_1fr]">
                <Fact label="Sectors" values={thesis.sectors} />
                <Fact label="Stages" values={thesis.stages} />
                <Fact label="Geography" values={thesis.geography} />
                {thesis.ticket ? (
                  <>
                    <dt className="text-muted-foreground">Ticket size</dt>
                    <dd className="flex flex-wrap items-baseline gap-x-2" data-testid="ticket">
                      <span className="font-mono tabular-nums">{thesis.ticket.label}</span>
                      {thesis.ticket.estimate ? (
                        <span className="rounded-sm border px-1 text-[10px] text-muted-foreground uppercase">Estimate</span>
                      ) : null}
                      <span className="text-[11px]">
                        <SourceLink url={thesis.ticket.sourceUrl}>source</SourceLink>
                      </span>
                    </dd>
                  </>
                ) : null}
              </dl>
            </Section>
          ) : null}

          {portfolio ? (
            <Section
              id="portfolio"
              title="Portfolio"
              count={portfolio.companies.length}
              footer={<SourceLinks urls={unique(portfolio.companies.map((c) => c.sourceUrl))} />}
            >
              <ul className="grid gap-x-4 sm:grid-cols-2 xl:grid-cols-3">
                {portfolio.companies.map((company, i) => (
                  <li key={`${i}-${company.name}`} className="flex min-w-0 items-baseline justify-between gap-2 border-b py-1.5 text-[13px]">
                    <span className="min-w-0 truncate">
                      {company.url ? <SourceLink url={company.url}>{company.name}</SourceLink> : company.name}
                    </span>
                    {company.sector ? (
                      <span className="shrink-0 text-[11px] text-muted-foreground">{company.sector}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
              {portfolio.mayBeIncomplete ? (
                <p className="text-[11px] text-muted-foreground">
                  At most {portfolio.companies.length} companies are recorded per fund; the source may list more.
                </p>
              ) : null}
            </Section>
          ) : null}

          {team ? (
            <Section
              id="team"
              title="Investment team"
              count={team.length}
              footer={<SourceLinks urls={unique(team.map((t) => t.sourceUrl))} />}
            >
              <ul className="grid gap-x-4 sm:grid-cols-2 xl:grid-cols-3">
                {team.map((person) => (
                  <li key={person.name} className="border-b py-1.5 text-[13px]">
                    <p className="font-medium">{person.name}</p>
                    {person.designation ? (
                      <p className="text-xs text-muted-foreground">{person.designation}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          {contacts ? (
            <Section id="contacts" title="Contact information" count={contacts.length}>
              <ul className="divide-y rounded-md border">
                {contacts.map((contact) => (
                  <li key={contact.email} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-[13px]">
                    <span className="flex items-center gap-1 font-mono">
                      {contact.email}
                      <CopyButton text={contact.email} label={contact.email} />
                    </span>
                    {contact.personName ? (
                      <span>
                        {contact.personName}
                        {contact.designation ? <span className="text-muted-foreground"> · {contact.designation}</span> : null}
                      </span>
                    ) : null}
                    <span className="text-xs text-muted-foreground">{contact.typeLabel}</span>
                    <span className="text-xs text-muted-foreground">{contact.statusLabel}</span>
                    <span className="text-[11px]">
                      <SourceLink url={contact.sourceUrl}>source</SourceLink>
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
        </div>

        {sources ? (
          <aside className="min-w-0 lg:sticky lg:top-4 lg:self-start">
            <Section id="sources" title="Sources" count={sources.length}>
              <ul className="space-y-3">
                {sources.map((source) => (
                  <li key={source.url} className="space-y-1 rounded-md border p-2.5 text-xs">
                    <SourceLink url={source.url}>{shortUrl(source.url)}</SourceLink>
                    <p className="flex flex-wrap gap-x-2 text-[11px] text-muted-foreground">
                      <span>{source.typeLabel}</span>
                      {source.lastChecked ? <span>Checked {source.lastChecked}</span> : null}
                      {source.usedForTicket ? <span className="text-brand">Ticket source</span> : null}
                    </p>
                    {source.evidence.length > 0 ? (
                      <details className="group">
                        <summary className="cursor-pointer text-[11px] text-muted-foreground select-none hover:text-foreground">
                          {source.evidence.length} {source.evidence.length === 1 ? "quote" : "quotes"} recorded
                        </summary>
                        <dl className="mt-1.5 space-y-1.5">
                          {source.evidence.map((item) => (
                            <div key={item.label}>
                              <dt className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">{item.label}</dt>
                              <dd className="border-l-2 border-brand/30 pl-2 leading-snug">“{item.text}”</dd>
                            </div>
                          ))}
                        </dl>
                      </details>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Section>
          </aside>
        ) : null}
      </div>
    </article>
  );
}

function Section({
  id,
  title,
  count,
  footer,
  children,
}: {
  id: string;
  title: string;
  count?: number;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-heading`} data-testid={`section-${id}`} className="space-y-3">
      <h2 id={`${id}-heading`} className="flex items-baseline gap-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {title}
        {count !== undefined ? <span className="font-mono tabular-nums">{count}</span> : null}
      </h2>
      {children}
      {footer}
    </section>
  );
}

function Fact({ label, values }: { label: string; values: string[] }) {
  if (values.length === 0) return null;
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>
        <ul className="flex flex-wrap gap-1">
          {values.map((value) => (
            <li key={value} className="rounded-sm border px-1.5 text-[11px] leading-[18px]">
              {value}
            </li>
          ))}
        </ul>
      </dd>
    </>
  );
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}
