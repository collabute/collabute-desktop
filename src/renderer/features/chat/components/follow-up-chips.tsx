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
          className="inline-flex h-[30px] max-w-full items-center rounded-full border border-border px-3 text-[13px] text-muted-foreground transition-colors hover:border-chat-border-strong hover:bg-chat-inset hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <span className="truncate">{text}</span>
        </button>
      ))}
    </div>
  );
}
