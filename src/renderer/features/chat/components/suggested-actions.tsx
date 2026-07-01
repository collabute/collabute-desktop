import { cn } from "@renderer/lib/utils";

interface SuggestedActionsProps {
  /** Offer sentence shown as a muted label above the chips. */
  leadIn: string;
  /** Ordered action item texts. */
  actions: string[];
  /** Called with the chosen action text; sends it as a new user message. */
  onSelect: (text: string) => void;
  className?: string;
}

/**
 * Clickable, send-on-tap chips for the assistant's suggested next actions.
 * `not-prose` keeps Tailwind typography from styling the buttons. Chips are
 * subordinate to the message body: small muted label, text-sm chip rows.
 */
export function SuggestedActions({
  leadIn,
  actions,
  onSelect,
  className,
}: SuggestedActionsProps) {
  if (actions.length === 0) return null;

  return (
    <div className={cn("not-prose mt-2 space-y-2", className)}>
      {leadIn ? (
        <p className="text-[11px] font-medium text-muted-foreground/80">
          {leadIn}
        </p>
      ) : null}
      <div className="space-y-2">
        {actions.map((action, index) => (
          <button
            key={index}
            type="button"
            onClick={() => onSelect(action)}
            className="flex w-full items-start gap-3 rounded-2xl border border-border/70 bg-muted/15 px-3.5 py-3 text-left transition-colors hover:border-border hover:bg-muted/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border/60 bg-background/70 text-xs font-semibold text-muted-foreground">
              {index + 1}
            </span>
            <span className="min-w-0 text-sm font-medium text-foreground">
              {action}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
