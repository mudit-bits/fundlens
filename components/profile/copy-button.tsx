"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Copies text to the clipboard and says whether it worked. With children, shows a text button. */
export function CopyButton({ text, label, children }: { text: string; label: string; children?: ReactNode }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 2000);
  }

  const icon = state === "copied" ? <Check className="text-brand" /> : <Copy />;
  const status = (
    <span className="sr-only" role="status">
      {state === "copied" ? "Copied" : state === "failed" ? "Could not copy" : ""}
    </span>
  );

  if (children) {
    return (
      <Button variant="outline" size="xs" onClick={copy} aria-label={`Copy ${label}`}>
        {icon}
        {state === "copied" ? "Copied" : state === "failed" ? "Could not copy" : children}
        {status}
      </Button>
    );
  }
  return (
    <Button variant="ghost" size="icon-xs" onClick={copy} aria-label={`Copy ${label}`} title={`Copy ${label}`}>
      {icon}
      {status}
    </Button>
  );
}
