import { getIntlLocale, t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  ArrowRight01Icon,
  BalanceScaleIcon,
  CheckmarkCircle01Icon,
  Tag01Icon,
  Target01Icon,
  Video02Icon,
} from "@hugeicons/core-free-icons";
import { motion } from "framer-motion";
import type { MemoryTrace } from "@shared/types";
import { cn } from "@renderer/lib/utils";

const ICON_MAP = {
  meeting: Video02Icon,
  decision: BalanceScaleIcon,
  topic: Tag01Icon,
  task: CheckmarkCircle01Icon,
  outcome: Target01Icon,
} as const;

interface MemoryTraceTooltipProps {
  trace: MemoryTrace;
  onNavigate?: (trace: MemoryTrace) => void;
}

export function MemoryTraceTooltip({
  trace,
  onNavigate,
}: MemoryTraceTooltipProps) {
  const Icon = ICON_MAP[trace.type] ?? Tag01Icon;

  const formattedDate = trace.date
    ? new Date(trace.date).toLocaleDateString(getIntlLocale(), {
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
        "bg-popover border border-border rounded-[14px] shadow-lg",
        "px-3 py-2 max-w-[240px] pointer-events-auto"
      )}
      onClick={(e) => {
        e.stopPropagation();
        onNavigate?.(trace);
      }}
    >
      <div className="flex items-center gap-2">
        <HugeiconsIcon
          icon={Icon}
          size={14}
          weight="bold"
          className="text-muted-foreground shrink-0"
        />
        <span
          dir="auto"
          className="text-meta font-medium text-foreground truncate"
        >
          {trace.title}
        </span>
      </div>
      {formattedDate && (
        <p className="text-caption text-muted-foreground mt-0.5 ms-[22px]">
          {formattedDate}
        </p>
      )}
      {onNavigate && (
        <div className="flex items-center gap-1 mt-1.5 ms-[22px]">
          <span className="text-caption text-lavender underline-offset-4 hover:underline cursor-pointer">
            {t("View")}
          </span>
          <HugeiconsIcon
            icon={ArrowRight01Icon}
            size={10}
            className="text-lavender rtl:-scale-x-100"
          />
        </div>
      )}
    </motion.div>
  );
}
