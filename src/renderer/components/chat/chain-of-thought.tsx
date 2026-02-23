import { useEffect, useMemo, useRef, useState } from "react";
import {
  CaretRightIcon,
  CheckCircleIcon,
  CircleNotchIcon,
  ClockIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "../../lib/utils";
import { getToolIcon, getToolLabel } from "./artifacts/types";
import type { AssistantTraceStep } from "../../lib/assistant-trace";

interface ChainOfThoughtProps {
  steps: AssistantTraceStep[];
  isStreaming?: boolean;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

export function ChainOfThought({
  steps,
  isStreaming = false,
  open,
  defaultOpen = false,
  onOpenChange,
  className,
}: ChainOfThoughtProps) {
  const shouldReduceMotion = useReducedMotion();
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = typeof open === "boolean";
  const isOpen = isControlled ? open : internalOpen;
  const wasStreamingRef = useRef(isStreaming);

  const setOpen = (nextOpen: boolean) => {
    if (!isControlled) {
      setInternalOpen(nextOpen);
    }
    onOpenChange?.(nextOpen);
  };

  useEffect(() => {
    if (isStreaming && !isOpen) {
      setOpen(true);
    } else if (!isStreaming && wasStreamingRef.current && isOpen) {
      setOpen(false);
    }
    wasStreamingRef.current = isStreaming;
  }, [isOpen, isStreaming]);

  const headerText = useMemo(() => {
    if (isStreaming) return "Thinking";
    return `Thought process (${steps.length})`;
  }, [isStreaming, steps.length]);

  if (steps.length === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.15 }}
      className={cn("rounded-md border border-border/60 bg-muted/20", className)}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setOpen(!isOpen)}
        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        <motion.div
          animate={{ rotate: isOpen ? 90 : 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.15 }}
        >
          <CaretRightIcon className="h-3.5 w-3.5" />
        </motion.div>
        <span className="font-medium">{headerText}</span>
        <span className="ml-auto text-[10px]">{steps.length} steps</span>
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
            className="overflow-hidden border-t border-border/50"
          >
            <div className="px-2.5 py-2">
              {steps.map((step) => {
                const toolIcon = getToolIcon(step.toolName);
                const ToolIcon = toolIcon.icon;
                const label = getToolLabel(step.toolName);

                return (
                  <div
                    key={step.id}
                    className="flex items-center gap-2 py-1 text-xs text-muted-foreground"
                  >
                    <ToolIcon className={cn("h-3.5 w-3.5 shrink-0", toolIcon.className)} />
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    <StepStatus status={step.status} />
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function StepStatus({
  status,
}: {
  status: AssistantTraceStep["status"];
}) {
  if (status === "active") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] text-accent">
        <motion.span
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
        >
          <CircleNotchIcon className="h-3 w-3" />
        </motion.span>
        Active
      </span>
    );
  }

  if (status === "complete") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
        <CheckCircleIcon className="h-3 w-3" />
        Done
      </span>
    );
  }

  if (status === "error") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] text-red-400">
        <WarningCircleIcon className="h-3 w-3" />
        Failed
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
      <ClockIcon className="h-3 w-3" />
      Pending
    </span>
  );
}
