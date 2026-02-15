import { motion } from "framer-motion";
import {
  VideoCameraIcon,
  ScalesIcon,
  TagIcon,
  ListChecksIcon,
  TargetIcon,
  ArrowRightIcon,
} from "@phosphor-icons/react";
import type { MemoryTrace } from "../../../shared/types";
import { cn } from "../../lib/utils";

const ICON_MAP = {
  meeting: VideoCameraIcon,
  decision: ScalesIcon,
  topic: TagIcon,
  task: ListChecksIcon,
  outcome: TargetIcon,
} as const;

interface MemoryTraceTooltipProps {
  trace: MemoryTrace;
  onNavigate?: (trace: MemoryTrace) => void;
}

export function MemoryTraceTooltip({
  trace,
  onNavigate,
}: MemoryTraceTooltipProps) {
  const Icon = ICON_MAP[trace.type] ?? TagIcon;

  const formattedDate = trace.date
    ? new Date(trace.date).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 2 }}
      transition={{ duration: 0.15, ease: "easeOut" }}
      className={cn(
        "absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50",
        "bg-popover border border-border rounded-none",
        "px-3 py-2 max-w-[240px] pointer-events-auto",
      )}
      onClick={(e) => {
        e.stopPropagation();
        onNavigate?.(trace);
      }}
    >
      <div className="flex items-center gap-2">
        <Icon
          size={14}
          weight="bold"
          className="text-muted-foreground shrink-0"
        />
        <span className="text-[12px] font-medium text-foreground truncate">
          {trace.title}
        </span>
      </div>
      {formattedDate && (
        <p className="text-[11px] text-muted-foreground mt-0.5 ml-[22px]">
          {formattedDate}
        </p>
      )}
      {onNavigate && (
        <div className="flex items-center gap-1 mt-1.5 ml-[22px]">
          <span className="text-[11px] text-blue-400 hover:text-blue-300 cursor-pointer">
            View
          </span>
          <ArrowRightIcon size={10} className="text-blue-400" />
        </div>
      )}
    </motion.div>
  );
}
