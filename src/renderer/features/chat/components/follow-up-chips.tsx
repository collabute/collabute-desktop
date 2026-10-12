import type { ReactNode } from "react";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";

export const FOLLOW_UP_CHIP_CLASSNAME =
  "inline-flex h-[30px] max-w-full items-center rounded-full border border-border px-3 text-small text-muted-foreground transition-colors hover:border-chat-border-strong hover:bg-chat-inset hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

interface FollowUpChipsProps {
  suggestions: string[];
  onSelect: (text: string) => void;
  /** A chip of its own shown before the suggestions (e.g. "Fill this page"). */
  leading?: ReactNode;
  className?: string;
}

export function FollowUpChips({
  suggestions,
  onSelect,
  leading,
  className,
}: FollowUpChipsProps) {
  if (suggestions.length === 0 && !leading) return null;

  return (
    <div
      role="group"
      aria-label={t("Suggested replies")}
      className={cn("mb-2 flex flex-wrap items-center gap-1.5", className)}
    >
      {leading}
      {suggestions.slice(0, 3).map((text) => (
        <button
          key={text}
          type="button"
          onClick={() => onSelect(text)}
          className={FOLLOW_UP_CHIP_CLASSNAME}
        >
          <span dir="auto" className="truncate">
            {text}
          </span>
        </button>
      ))}
    </div>
  );
}
