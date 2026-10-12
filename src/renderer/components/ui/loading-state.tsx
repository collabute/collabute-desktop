import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";

/** Reserved rows avoid a centered spinner replacing an entire content surface. */
export function LoadingState({
  label = t("Loading…"),
  rows = 4,
  className,
}: {
  label?: string;
  rows?: number;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn("w-full space-y-4 py-5", className)}
    >
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="space-y-2">
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="flex min-h-20 items-center gap-4 rounded-[var(--radius-panel)] border border-border/50 bg-card/40 p-4"
          >
            <div className="ui-skeleton size-9 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1 space-y-2.5">
              <div
                className={cn(
                  "ui-skeleton h-3 rounded",
                  index % 2 ? "w-2/5" : "w-3/5"
                )}
              />
              <div className="ui-skeleton h-2.5 w-1/3 rounded" />
            </div>
          </div>
        ))}
      </div>
      <p
        className="text-center text-xs text-muted-foreground"
        aria-hidden="true"
      >
        {label}
      </p>
    </div>
  );
}
