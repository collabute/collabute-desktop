import type { CSSProperties } from "react";
import { useReducedMotion } from "framer-motion";

interface StreamingIndicatorProps {
  className?: string;
}

const STREAMING_INDICATOR_GRID_SIZE = 4;
const DIAGONAL_DELAY_MS = 90;

const STREAMING_INDICATOR_DOTS = Array.from(
  { length: STREAMING_INDICATOR_GRID_SIZE * STREAMING_INDICATOR_GRID_SIZE },
  (_, index) => {
    const row = Math.floor(index / STREAMING_INDICATOR_GRID_SIZE);
    const column = index % STREAMING_INDICATOR_GRID_SIZE;

    return {
      key: `${row}-${column}`,
      diagonal: row + column,
    };
  }
);

export function StreamingIndicator({ className }: StreamingIndicatorProps) {
  const shouldReduceMotion = useReducedMotion();
  const rootClassName = `inline-flex items-center gap-1.5 ${className || ""}`.trim();

  if (shouldReduceMotion) {
    return (
      <div className={rootClassName} role="status" aria-live="polite">
        <div
          aria-hidden="true"
          className="grid grid-cols-4 gap-0.5"
        >
          {STREAMING_INDICATOR_DOTS.map((dot) => (
            <span
              key={dot.key}
              className="h-[2.5px] w-[2.5px] rounded-full bg-[var(--streaming-indicator-dot)] opacity-30"
            />
          ))}
        </div>
        <span className="text-[11px] font-medium text-muted-foreground">
          Thinking...
        </span>
      </div>
    );
  }

  return (
    <div className={rootClassName} role="status" aria-live="polite">
      <div
        aria-hidden="true"
        className="grid grid-cols-4 gap-0.5"
      >
        {STREAMING_INDICATOR_DOTS.map((dot) => (
          <span
            key={dot.key}
            className="streaming-indicator-dot h-[2.5px] w-[2.5px] rounded-full"
            style={
              {
                animationDelay: `${dot.diagonal * DIAGONAL_DELAY_MS}ms`,
              } satisfies CSSProperties
            }
          />
        ))}
      </div>
      <span className="text-[11px] font-medium text-muted-foreground">
        Thinking...
      </span>
    </div>
  );
}
