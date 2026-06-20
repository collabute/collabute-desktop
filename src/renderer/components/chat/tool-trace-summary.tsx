import { useState } from "react";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "../../lib/utils";
import { getToolIcon } from "./artifacts/types";
import type { AssistantTraceStep } from "../../lib/assistant-trace";

interface ToolTraceSummaryProps {
  steps: AssistantTraceStep[];
  className?: string;
}

/**
 * Collapsed post-turn disclosure of the tools the assistant used. Callers
 * render it only once the turn completes — the inline status line owns the
 * in-flight state.
 */
export function ToolTraceSummary({ steps, className }: ToolTraceSummaryProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  if (steps.length === 0) return null;

  return (
    <div className={cn("w-full", className)}>
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded((prev) => !prev)}
        className="flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
      >
        <motion.span
          animate={{ rotate: isExpanded ? 90 : 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.15 }}
          className="inline-flex"
        >
          <HugeiconsIcon
            icon={ArrowRight01Icon}
            className="h-3 w-3 shrink-0"
          />
        </motion.span>
        Used {steps.length} {steps.length === 1 ? "tool" : "tools"}
      </button>

      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.ul
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.18 }}
            className="overflow-hidden pl-1.5"
          >
            {steps.map((step) => {
              const toolIcon = getToolIcon(step.key);
              const ToolIcon = toolIcon.icon;
              return (
                <li
                  key={step.id}
                  className="flex items-center gap-2 py-1 text-[11px] text-muted-foreground"
                >
                  <ToolIcon
                    className={cn("h-3.5 w-3.5 shrink-0", toolIcon.className)}
                  />
                  <span className="min-w-0 flex-1 truncate">{step.label}</span>
                  {step.status === "error" && (
                    <span className="shrink-0 text-destructive">Failed</span>
                  )}
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
