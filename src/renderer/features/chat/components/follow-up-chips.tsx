import { cn } from "@renderer/lib/utils";

interface FollowUpChipsProps {
  suggestions: string[];
  onSelect: (text: string) => void;
  className?: string;
}

export function FollowUpChips({
  suggestions,
  onSelect,
  className,
}: FollowUpChipsProps) {
  if (suggestions.length === 0) return null;

  return (
    <div
      role="group"
      aria-label="Suggested replies"
      className={cn("mb-2 flex flex-wrap items-center gap-1.5", className)}
    >
      {suggestions.slice(0, 3).map((text) => (
        <button
          key={text}
          type="button"
          onClick={() => onSelect(text)}
          className="rounded-full border border-border/70 bg-muted/40 px-3 py-1 text-xs text-foreground/90 transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
        >
          {text}
        </button>
      ))}
    </div>
  );
}
