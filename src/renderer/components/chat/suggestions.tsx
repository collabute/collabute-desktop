import type { HTMLAttributes } from "react"
import { cn } from "../../lib/utils"

// Suggestions container
interface SuggestionsProps extends HTMLAttributes<HTMLDivElement> {}

export function Suggestions({ className, children, ...props }: SuggestionsProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-center gap-2",
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

// Individual suggestion chip
interface SuggestionProps extends Omit<HTMLAttributes<HTMLButtonElement>, "onClick"> {
  suggestion: string
  onClick?: (suggestion: string) => void
}

export function Suggestion({
  suggestion,
  onClick,
  className,
  children,
  ...props
}: SuggestionProps) {
  const handleClick = () => {
    onClick?.(suggestion)
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={cn(
        "rounded-full border border-neutral-700 bg-neutral-800/50 px-4 py-2 text-sm text-neutral-300 transition-all hover:border-violet-500/50 hover:bg-violet-500/10 hover:text-violet-300",
        className
      )}
      {...props}
    >
      {children ?? suggestion}
    </button>
  )
}

// Default suggestions for meetings
export const DEFAULT_MEETING_SUGGESTIONS = [
  "Summarize the key points",
  "What action items were discussed?",
  "What decisions were made?",
  "Who said what about the project?",
]
