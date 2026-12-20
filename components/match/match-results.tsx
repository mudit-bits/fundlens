import Link from "next/link";
import { AlertTriangle, CircleHelp, Info, SearchX, Sparkles } from "lucide-react";
import type { MatchResponse, MatchResult } from "@/lib/match";
import { Skeleton } from "@/components/ui/skeleton";
import { StateMessage } from "@/components/state-message";
import { SourceLink, SourceLinks } from "@/components/profile/source-links";
import { BookmarkButton } from "@/components/saved/bookmark-button";

export function MatchResults({ result }: { result: MatchResponse }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span
          data-testid="match-mode"
          data-mode={result.mode}
          className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium"
        >
          {result.mode === "ai" ? <Sparkles aria-hidden className="size-3 text-brand" /> : null}
          {result.mode === "ai" ? "AI-ranked (Claude)" : "Rule-based"}
        </span>
        <span className="text-muted-foreground" data-testid="match-count">
          {result.compatibleCount} of {result.totalFunds} funds are compatible
          {result.matches.length < result.compatibleCount ? `; showing the top ${result.matches.length}` : ""}.
        </span>
      </div>

      <p
        data-testid="score-disclaimer"
        className="flex gap-2 rounded-md border border-brand/30 bg-brand-soft px-3 py-2 text-sm"
      >
        <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
        <span>
          Scores are an approximate ranking of fit based on our database, not a probability of investment.
          {result.mode === "ai" ? " Claude chose the order and wrote the explanations; every fact shown is checked against our database." : null}
        </span>
      </p>

      {result.aiNote ? (
        <p data-testid="ai-note" className="flex gap-2 rounded-md border px-3 py-2 text-sm text-muted-foreground">
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
          {result.aiNote}
        </p>
      ) : null}

      {result.matches.length === 0 ? (
        <StateMessage
          icon={SearchX}
          title="No compatible funds"
          description="Every fund in our database has a documented stage or geography that rules this startup out. See the reasons below, or try another stage."
        />
      ) : (
        <ol className="space-y-3">
          {result.matches.map((match, index) => (
            <MatchCard key={match.slug} match={match} rank={index + 1} />
          ))}
        </ol>
      )}

      {result.excluded.length > 0 ? (
        <details className="rounded-md border px-3 py-2 text-sm" data-testid="excluded">
          <summary className="cursor-pointer font-medium">
            {result.excluded.length} {result.excluded.length === 1 ? "fund" : "funds"} excluded
          </summary>
          <ul className="mt-2 space-y-2">
            {result.excluded.map((fund) => (
              <li key={fund.slug} data-testid="excluded-fund" data-slug={fund.slug} className="space-y-0.5">
                <Link href={`/funds/${fund.slug}`} className="font-medium hover:underline">{fund.name}</Link>
                {fund.reasons.map((reason) => (
                  <p key={reason} className="text-muted-foreground">{reason}</p>
                ))}
                <SourceLinks urls={fund.sources} />
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

function MatchCard({ match, rank }: { match: MatchResult; rank: number }) {
  return (
    <li data-testid="match-card" data-slug={match.slug} className="space-y-3 rounded-lg border bg-card p-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 font-mono text-xs text-muted-foreground tabular-nums">{rank}</span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <Link href={`/funds/${match.slug}`} data-testid="match-name" className="font-semibold hover:underline">
            {match.name}
          </Link>
          <div className="flex items-center gap-2" data-testid="match-score" data-score={match.score}>
            <div className="h-1.5 w-28 overflow-hidden rounded-full bg-muted" aria-hidden>
              <div className="h-full rounded-full bg-brand" style={{ width: `${match.score}%` }} />
            </div>
            <span className="text-xs tabular-nums">
              <span className="font-medium">{match.score}</span>
              <span className="text-muted-foreground">/100 approximate fit</span>
            </span>
          </div>
        </div>
        <BookmarkButton slug={match.slug} name={match.name} />
      </div>

      <div className="space-y-1">
        {match.summaryBy === "ai" ? (
          <p className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            <Sparkles aria-hidden className="size-3" /> Claude&apos;s explanation
          </p>
        ) : null}
        <p data-testid="match-summary" data-by={match.summaryBy} className="text-sm">{match.summary}</p>
      </div>

      {match.reasons.length > 0 ? (
        <ul className="space-y-1 text-sm" data-testid="match-reasons">
          {match.reasons.map((reason) => (
            <li key={reason.kind} data-kind={reason.kind} className="space-y-0.5">
              <p>✓ {reason.text}</p>
              <SourceLinks urls={reason.sources} />
            </li>
          ))}
        </ul>
      ) : null}

      {match.relevantPortfolio.length > 0 ? (
        <div className="space-y-1" data-testid="match-portfolio">
          <p className="text-xs font-medium text-muted-foreground">Relevant portfolio companies</p>
          <ul className="flex flex-wrap gap-1.5">
            {match.relevantPortfolio.map((company) => (
              <li key={company.name} data-name={company.name} className="rounded-md border px-2 py-0.5 text-xs">
                {company.name}
                {company.sector ? <span className="text-muted-foreground"> · {company.sector}</span> : null}{" "}
                <SourceLink url={company.sourceUrl}><span className="sr-only">Source for {company.name}</span></SourceLink>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {match.thesisEvidence ? (
        <figure className="space-y-1" data-testid="match-evidence">
          <figcaption className="text-xs font-medium text-muted-foreground">From the fund&apos;s stated focus</figcaption>
          <blockquote className="border-l-2 border-brand/40 pl-3 text-sm italic">“{match.thesisEvidence.quote}”</blockquote>
          <SourceLinks urls={[match.thesisEvidence.sourceUrl]} />
        </figure>
      ) : null}

      {match.concerns.length > 0 || match.aiNotes.length > 0 ? (
        <div className="space-y-1 text-sm" data-testid="match-concerns">
          <p className="text-xs font-medium text-muted-foreground">Incompatibilities and warnings</p>
          <ul className="space-y-1">
            {match.concerns.map((concern) => (
              <li key={concern.text} className="space-y-0.5">
                <p className="flex gap-1.5"><AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0 text-amber-600" />{concern.text}</p>
                <SourceLinks urls={concern.sources} />
              </li>
            ))}
            {match.aiNotes.map((note) => (
              <li key={note} data-testid="ai-concern" className="flex gap-1.5 text-muted-foreground">
                <Sparkles aria-hidden className="mt-0.5 size-3.5 shrink-0" />Claude: {note}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {match.missing.length > 0 ? (
        <div className="space-y-1 text-sm" data-testid="match-missing">
          <p className="text-xs font-medium text-muted-foreground">Missing information</p>
          <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-muted-foreground">
            {match.missing.map((item) => (
              <li key={item} className="flex items-center gap-1"><CircleHelp aria-hidden className="size-3.5" />{item}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {match.sources.length > 0 ? (
        <div data-testid="match-sources" className="border-t pt-2">
          <SourceLinks urls={match.sources} />
        </div>
      ) : null}
    </li>
  );
}

export function MatchResultsSkeleton() {
  return (
    <div className="space-y-3" data-testid="match-loading">
      <Skeleton className="h-9 w-full" />
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-40 w-full" />
      ))}
    </div>
  );
}
