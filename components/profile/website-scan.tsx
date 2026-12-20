"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, ScanSearch } from "lucide-react";
import type { LastScan } from "@/lib/funds";
import { formatScanTime, scanMessage, type ScanStatus, type ScanView } from "@/lib/scanner/view";
import { Button } from "@/components/ui/button";
import { CopyButton } from "./copy-button";
import { SourceLink } from "./source-links";

type State =
  | { kind: "idle" }
  | { kind: "scanning" }
  | { kind: "error"; message: string }
  | { kind: "done"; view: ScanView };

/** "Scan website for contacts": runs the scan and shows what it found, or why it could not. */
export function WebsiteScan({ slug, website, lastScan }: { slug: string; website: string | null; lastScan: LastScan | null }) {
  const [state, setState] = useState<State>({ kind: "idle" });

  async function scan() {
    setState({ kind: "scanning" });
    try {
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (body && typeof body === "object" && "status" in body && "message" in body) {
        setState({ kind: "done", view: body as ScanView });
        return;
      }
      const message =
        body && typeof body === "object" && "error" in body && typeof body.error === "string"
          ? body.error
          : "Something went wrong. Please try again.";
      setState({ kind: "error", message });
    } catch {
      setState({ kind: "error", message: "Could not reach the server. Check your connection and try again." });
    }
  }

  if (!website) return null;
  const scanning = state.kind === "scanning";
  const last =
    lastScan && state.kind === "idle"
      ? {
          when: formatScanTime(lastScan.scannedAt),
          text: scanMessage(lastScan.status as ScanStatus, lastScan.reason, lastScan.pagesScanned, lastScan.contactsFound),
        }
      : null;

  return (
    <section aria-labelledby="scan-heading" data-testid="website-scan" className="space-y-3 rounded-lg border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h2 id="scan-heading" className="text-sm font-medium">Contacts on the fund&apos;s website</h2>
          <p className="text-xs text-muted-foreground">
            Looks for email addresses the fund lists publicly on its own website. Found addresses are unverified.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={scan} disabled={scanning}>
          {scanning ? <Loader2 aria-hidden className="animate-spin" /> : <ScanSearch aria-hidden />}
          {scanning ? "Scanning…" : "Scan website for contacts"}
        </Button>
      </div>

      <div aria-live="polite" className="space-y-2 text-sm">
        {scanning ? (
          <p data-testid="scan-scanning" className="text-muted-foreground">
            Scanning up to 8 pages of the fund&apos;s website. This can take up to a minute.
          </p>
        ) : null}
        {last ? (
          <p data-testid="scan-last" className="text-xs text-muted-foreground">
            Last scanned {last.when}: {last.text}
          </p>
        ) : null}
        {state.kind === "error" ? (
          <p role="alert" data-testid="scan-error" className="flex gap-1.5 text-destructive">
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
            {state.message}
          </p>
        ) : null}
        {state.kind === "done" ? <ScanResult view={state.view} /> : null}
      </div>
    </section>
  );
}

function ScanResult({ view }: { view: ScanView }) {
  const ok = view.status === "success" || view.status === "partial";
  return (
    <div data-testid="scan-result" data-status={view.status} className="space-y-2">
      <p className="flex gap-1.5" data-testid="scan-message">
        {ok ? (
          <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
        ) : (
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-600" />
        )}
        <span>{view.message}</span>
      </p>
      <p className="text-xs text-muted-foreground" data-testid="scan-meta">
        {view.pagesScanned} {view.pagesScanned === 1 ? "page" : "pages"} scanned · {view.contactsFound} found
        {view.scannedAt ? ` · ${view.cached ? "saved result from" : "scanned"} ${formatScanTime(view.scannedAt)}` : ""}
      </p>
      {view.contacts.length > 0 ? (
        <ul className="divide-y rounded-md border" data-testid="scan-contacts">
          {view.contacts.map((contact) => (
            <li key={contact.email} data-email={contact.email} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-[13px]">
              <span className="flex items-center gap-1 font-mono">
                {contact.email}
                <CopyButton text={contact.email} label={contact.email} />
              </span>
              <span className="text-xs text-muted-foreground">{contact.contactType === "generic" ? "General inbox" : "Person"}</span>
              <span className="text-xs text-muted-foreground">Unverified</span>
              <span className="text-[11px]">
                <SourceLink url={contact.sourceUrl}>source</SourceLink>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {view.heldForReview > 0 ? (
        <p className="text-xs text-muted-foreground" data-testid="scan-held">
          {view.heldForReview} named {view.heldForReview === 1 ? "person's address is" : "people's addresses are"} held for review and not shown.
        </p>
      ) : null}
    </div>
  );
}
