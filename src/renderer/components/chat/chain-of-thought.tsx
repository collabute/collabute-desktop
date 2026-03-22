import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CheckmarkCircle01Icon, Clock01Icon, NineCircleIcon, RootCircleIcon } from "@hugeicons/core-free-icons";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "../../lib/utils";
import { getToolIcon, getToolLabel } from "./artifacts/types";
import type { AssistantTraceStep } from "../../lib/assistant-trace";

interface ToolTraceProps {
  steps: AssistantTraceStep[];
  className?: string;
}

export function ToolTrace({ steps, className }: ToolTraceProps) {
  const shouldReduceMotion = useReducedMotion();

  if (steps.length === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.15 }}
      className={cn("w-full", className)}
    >
      <div className="flex items-center gap-2 px-1 py-1.5 text-xs text-muted-foreground">
        <span className="font-medium">Tools used</span>
        <span className="text-[10px]">
          {steps.length} {steps.length === 1 ? "tool" : "tools"}
        </span>
      </div>

      <div className="relative mt-1.5 pb-2">
        <span className="pointer-events-none absolute left-[8px] top-[6px] bottom-[6px] w-px bg-border/80" />
        <div className="space-y-1.5">
          {steps.map((step) => {
            const toolIcon = getToolIcon(step.key);
            const ToolIcon = toolIcon.icon;
            const label = step.label || getToolLabel(step.key);
            const circleClassName =
              step.status === "complete"
                ? "bg-emerald-400"
                : step.status === "error"
                  ? "bg-red-400"
                  : step.status === "active"
                    ? "bg-accent"
                    : "bg-muted-foreground";

            return (
              <motion.div
                key={step.id}
                initial={{ opacity: 0, y: 2 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.15 }}
                className="grid grid-cols-[18px_minmax(0,1fr)] gap-2"
              >
                <div className="relative flex justify-center pt-[4px]">
                  <span
                    className={cn(
                      "relative z-10 h-2.5 w-2.5 rounded-full border border-background/70",
                      circleClassName
                    )}
                  />
                </div>
                <div className="flex items-center gap-2 py-0.5 text-xs text-muted-foreground">
                  <ToolIcon
                    className={cn("h-3.5 w-3.5 shrink-0", toolIcon.className)}
                  />
                  <span className="min-w-0 flex-1 truncate">{label}</span>
                  <StepStatus status={step.status} />
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
}

function StepStatus({ status }: { status: AssistantTraceStep["status"] }) {
  if (status === "active") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] text-accent">
        <motion.span
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
        >
          <HugeiconsIcon icon={RootCircleIcon} className="h-3 w-3" />
        </motion.span>
        Active
      </span>
    );
  }

  if (status === "complete") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
        <HugeiconsIcon icon={CheckmarkCircle01Icon} className="h-3 w-3" />
        Done
      </span>
    );
  }

  if (status === "error") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] text-red-400">
        <HugeiconsIcon icon={NineCircleIcon} className="h-3 w-3" />
        Failed
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
      <HugeiconsIcon icon={Clock01Icon} className="h-3 w-3" />
      Pending
    </span>
  );
}

export { ToolTrace as ChainOfThought };
