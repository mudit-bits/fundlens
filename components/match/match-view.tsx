"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AlertCircle, Loader2, Search } from "lucide-react";
import { INPUT_UNIT } from "@/lib/currency";
import type { MatchResponse } from "@/lib/match";
import {
  DESCRIPTION_MAX,
  fieldErrorsOf,
  MatchInputSchema,
  NAME_MAX,
  type FieldErrors,
  type MatchField,
} from "@/lib/match-input";
import {
  CURRENCIES,
  GEOGRAPHIES,
  GEOGRAPHY_LABELS,
  SECTOR_LABELS,
  SECTORS,
  STAGE_LABELS,
  STAGES,
} from "@/lib/taxonomy";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StateMessage } from "@/components/state-message";
import { MatchResults, MatchResultsSkeleton } from "./match-results";

type FormValues = Record<MatchField, string>;

const INITIAL: FormValues = {
  name: "",
  description: "",
  sector: "",
  stage: "",
  amount: "",
  currency: "INR",
  geography: "india",
};

type Status =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "done"; result: MatchResponse };

const controlClass =
  "w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30";

export function MatchView({ aiEnabled }: { aiEnabled: boolean }) {
  const [values, setValues] = useState<FormValues>(INITIAL);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const controller = useRef<AbortController | null>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (status.kind === "done" || status.kind === "error") resultsHeading.current?.focus();
  }, [status.kind]);

  const set = (field: MatchField) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const candidate = {
      name: values.name,
      description: values.description,
      sector: values.sector,
      stage: values.stage,
      amount: values.amount.trim() === "" ? undefined : Number(values.amount),
      currency: values.currency,
      geography: values.geography,
    };
    const parsed = MatchInputSchema.safeParse(candidate);
    if (!parsed.success) {
      setErrors(fieldErrorsOf(parsed.error));
      return;
    }
    setErrors({});
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setStatus({ kind: "loading" });

    try {
      const response = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
        signal: abort.signal,
      });
      const body: unknown = await response.json().catch(() => null);
      if (response.ok && body && typeof body === "object" && "matches" in body) {
        setStatus({ kind: "done", result: body as MatchResponse });
        return;
      }
      const data = (body ?? {}) as { error?: unknown; fieldErrors?: FieldErrors };
      if (response.status === 400 && data.fieldErrors) setErrors(data.fieldErrors);
      setStatus({
        kind: "error",
        message: typeof data.error === "string" ? data.error : "Something went wrong. Please try again.",
      });
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      setStatus({ kind: "error", message: "Could not reach the server. Check your connection and try again." });
    }
  }

  const loading = status.kind === "loading";

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmit} noValidate className="space-y-4 rounded-lg border bg-card p-4" aria-busy={loading}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="name" label="Startup name" hint="Optional" error={errors.name}>
            <Input
              id="name"
              value={values.name}
              maxLength={NAME_MAX}
              onChange={(e) => set("name")(e.target.value)}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? "name-error" : undefined}
              autoComplete="organization"
            />
          </Field>
          <Field id="sector" label="Industry" error={errors.sector}>
            <select
              id="sector"
              value={values.sector}
              onChange={(e) => set("sector")(e.target.value)}
              aria-invalid={Boolean(errors.sector)}
              aria-describedby={errors.sector ? "sector-error" : undefined}
              className={cn(controlClass, "h-8")}
            >
              <option value="">Choose an industry</option>
              {SECTORS.map((s) => (
                <option key={s} value={s}>{SECTOR_LABELS[s]}</option>
              ))}
            </select>
          </Field>
        </div>

        <Field
          id="description"
          label="What does your startup do?"
          hint={`${values.description.trim().length} / ${DESCRIPTION_MAX}`}
          error={errors.description}
        >
          <textarea
            id="description"
            value={values.description}
            maxLength={DESCRIPTION_MAX}
            rows={4}
            onChange={(e) => set("description")(e.target.value)}
            aria-invalid={Boolean(errors.description)}
            aria-describedby={errors.description ? "description-error" : "description-help"}
            placeholder="For example: We help small retailers in tier-2 cities get working-capital loans using their sales data."
            className={cn(controlClass, "min-h-24 resize-y py-2")}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field id="stage" label="Fundraising stage" error={errors.stage}>
            <select
              id="stage"
              value={values.stage}
              onChange={(e) => set("stage")(e.target.value)}
              aria-invalid={Boolean(errors.stage)}
              aria-describedby={errors.stage ? "stage-error" : undefined}
              className={cn(controlClass, "h-8")}
            >
              <option value="">Choose a stage</option>
              {STAGES.map((s) => (
                <option key={s} value={s}>{STAGE_LABELS[s]}</option>
              ))}
            </select>
          </Field>
          <Field id="amount" label="Raising" error={errors.amount}>
            <div className="flex gap-1.5">
              <Input
                id="amount"
                inputMode="decimal"
                value={values.amount}
                onChange={(e) => set("amount")(e.target.value)}
                aria-invalid={Boolean(errors.amount)}
                aria-describedby={errors.amount ? "amount-error" : "amount-unit"}
                placeholder={values.currency === "INR" ? "4" : "1.5"}
              />
              <select
                aria-label="Currency"
                value={values.currency}
                onChange={(e) => set("currency")(e.target.value)}
                className={cn(controlClass, "h-8 w-auto shrink-0")}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>{INPUT_UNIT[c].label}</option>
                ))}
              </select>
            </div>
          </Field>
          <Field id="geography" label="Based in" error={errors.geography}>
            <select
              id="geography"
              value={values.geography}
              onChange={(e) => set("geography")(e.target.value)}
              aria-invalid={Boolean(errors.geography)}
              className={cn(controlClass, "h-8")}
            >
              {GEOGRAPHIES.map((g) => (
                <option key={g} value={g}>{GEOGRAPHY_LABELS[g]}</option>
              ))}
            </select>
          </Field>
        </div>

        <p id="description-help" data-testid="privacy-notice" className="text-xs text-muted-foreground">
          Your description is used for this search only and is not stored.
          {aiEnabled
            ? " To rank and explain the results, it is sent to Anthropic (Claude), an AI provider."
            : " It is not sent to any AI provider."}
        </p>

        <Button type="submit" disabled={loading} className="w-full sm:w-auto">
          {loading ? <Loader2 aria-hidden className="animate-spin" /> : <Search aria-hidden />}
          {loading ? "Finding investors…" : "Find investors"}
        </Button>
      </form>

      <section aria-live="polite" className="space-y-4">
        {status.kind !== "idle" ? (
          <h2 ref={resultsHeading} tabIndex={-1} className="text-base font-semibold outline-none">
            {status.kind === "loading" ? "Finding investors…" : status.kind === "error" ? "Search failed" : "Your matches"}
          </h2>
        ) : null}
        {status.kind === "loading" ? <MatchResultsSkeleton /> : null}
        {status.kind === "error" ? (
          <StateMessage
            icon={AlertCircle}
            tone="error"
            title="Could not find matches"
            description={status.message}
          />
        ) : null}
        {status.kind === "done" ? <MatchResults result={status.result} /> : null}
      </section>
    </div>
  );
}

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">{label}</label>
        {hint ? <span className="text-xs text-muted-foreground tabular-nums">{hint}</span> : null}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">{error}</p>
      ) : null}
    </div>
  );
}
