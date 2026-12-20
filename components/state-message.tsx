import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type StateMessageProps = {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  tone?: "default" | "error";
};

/** Shared layout for empty, error and not-found states. */
export function StateMessage({
  icon: Icon,
  title,
  description,
  action,
  tone = "default",
}: StateMessageProps) {
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className="flex flex-col items-center justify-center gap-3 rounded-md border border-dashed px-6 py-12 text-center"
    >
      <Icon
        aria-hidden
        className={
          tone === "error" ? "size-5 text-destructive" : "size-5 text-muted-foreground"
        }
      />
      <div className="space-y-1">
        <p className="text-sm font-medium">{title}</p>
        {description ? (
          <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}
