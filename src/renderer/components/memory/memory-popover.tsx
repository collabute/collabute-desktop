import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  ArrowUp01Icon,
  Brain01Icon,
  CallMinus02Icon,
  Cancel01Icon,
} from "@hugeicons/core-free-icons";
import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useOrgMemory } from "../../hooks";
import { cn } from "../../lib/utils";
import { EmptyState } from "../ui/empty-state";

const TREND_ICONS = {
  up: ArrowUp01Icon,
  down: ArrowDown01Icon,
  stable: CallMinus02Icon,
} as const;

interface MemoryPopoverProps {
  variant?: "icon" | "sidebar-row";
  isCompact?: boolean;
}

export function MemoryPopover({
  variant = "icon",
  isCompact = false,
}: MemoryPopoverProps) {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { data: memory, isLoading } = useOrgMemory();

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [isOpen]);

  const hasMemory = memory && memory.health.totalNodes > 0;

  const isSidebarRow = variant === "sidebar-row";

  return (
    <div ref={ref} className={cn("relative", isSidebarRow && "w-full")}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label="Org memory"
        className={cn(
          "transition-colors no-drag",
          isSidebarRow
            ? cn(
                "flex items-center rounded-md font-medium",
                isCompact
                  ? "justify-center p-2 w-full"
                  : "w-full gap-2.5 px-2.5 py-1.5",
                "text-muted-foreground hover:text-foreground"
              )
            : cn(
                "relative flex items-center justify-center w-8 h-8 rounded-md",
                "text-muted-foreground hover:text-foreground hover:bg-muted"
              )
        )}
      >
        <motion.div
          animate={hasMemory ? { opacity: [0.4, 0.7, 0.4] } : { opacity: 0.4 }}
          transition={
            hasMemory
              ? { duration: 4, repeat: Infinity, ease: "easeInOut" }
              : undefined
          }
        >
          <HugeiconsIcon icon={Brain01Icon} size={16} />
        </motion.div>
        {isSidebarRow && !isCompact && (
          <>
            <span className="flex-1 text-left">Memory</span>
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              size={12}
              className="text-muted-foreground shrink-0"
            />
          </>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className={cn(
              "absolute z-50 mt-1",
              isSidebarRow ? "left-0 top-full" : "top-full right-0",
              "w-[320px] bg-popover border border-border rounded-none",
              "overflow-hidden"
            )}
          >
            <div className="flex items-center justify-between px-3 py-2 border-b border-border">
              <span className="text-[12px] font-medium text-foreground">
                Org Memory
              </span>
              <button
                onClick={() => setIsOpen(false)}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={12} />
              </button>
            </div>

            {isLoading ? (
              <PopoverSkeleton />
            ) : !hasMemory ? (
              <EmptyState
                icon={Brain01Icon}
                title="Memory builds as you use Collabute"
                description="Meetings, decisions, and feedback train the system"
                variant="compact"
              />
            ) : (
              <PopoverContent memory={memory} />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function PopoverContent({
  memory,
}: {
  memory: NonNullable<ReturnType<typeof useOrgMemory>["data"]>;
}) {
  const { terminology, activeTopics, health, lastUpdated } = memory;
  const maxTags = 8;
  const visibleTags = terminology.slice(0, maxTags);
  const remaining = terminology.length - maxTags;

  const longTermPct =
    health.totalNodes > 0 ? (health.longTerm / health.totalNodes) * 100 : 0;

  const timeAgo = lastUpdated ? formatTimeAgo(lastUpdated) : "never";

  return (
    <div className="divide-y divide-border">
      {visibleTags.length > 0 && (
        <div className="px-3 py-2.5">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5">
            Terminology
          </p>
          <div className="flex flex-wrap gap-1">
            {visibleTags.map((tag, i) => (
              <motion.span
                key={tag}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.03 }}
                className="px-1.5 py-0.5 text-[11px] text-muted-foreground bg-muted rounded-none"
              >
                {tag}
              </motion.span>
            ))}
            {remaining > 0 && (
              <span className="px-1.5 py-0.5 text-[11px] text-muted-foreground">
                +{remaining}
              </span>
            )}
          </div>
        </div>
      )}

      {activeTopics.length > 0 && (
        <div className="px-3 py-2.5">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5">
            Active Topics
          </p>
          <div className="space-y-1">
            {activeTopics.slice(0, 5).map((topic) => {
              const TrendIcon = TREND_ICONS[topic.trend];
              return (
                <div
                  key={topic.name}
                  className="flex items-center justify-between text-[11px]"
                >
                  <span className="text-muted-foreground truncate mr-2">
                    {topic.name}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {topic.mentions > 0 && (
                      <span className="text-muted-foreground">
                        {topic.mentions}
                      </span>
                    )}
                    <HugeiconsIcon
                      icon={TrendIcon}
                      size={10}
                      className={cn(
                        topic.trend === "up" && "text-success",
                        topic.trend === "down" && "text-destructive",
                        topic.trend === "stable" && "text-muted-foreground"
                      )}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="px-3 py-2.5">
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5">
          Memory Health
        </p>
        <div className="flex items-center gap-2">
          <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${longTermPct}%` }}
              transition={{ duration: 0.6, ease: "easeOut" }}
              className="h-full bg-blue-500/60 rounded-full"
            />
          </div>
          <span className="text-[11px] text-muted-foreground shrink-0">
            {health.totalNodes}
          </span>
        </div>
        <div className="flex gap-3 mt-1">
          <span className="text-[10px] text-muted-foreground">
            Long-term: {health.longTerm}
          </span>
          <span className="text-[10px] text-muted-foreground">
            Short: {health.shortTerm}
          </span>
        </div>
      </div>

      <div className="px-3 py-2">
        <span className="text-[10px] text-muted-foreground">
          Last learned: {timeAgo}
        </span>
      </div>
    </div>
  );
}

function PopoverSkeleton() {
  return (
    <div className="p-3 space-y-3">
      {[1, 2, 3].map((i) => (
        <div key={i} className="space-y-1.5">
          <div className="h-2 w-16 bg-muted rounded-none animate-pulse" />
          <div className="h-3 w-full bg-muted rounded-none animate-pulse" />
        </div>
      ))}
    </div>
  );
}

function formatTimeAgo(dateStr: string): string {
  try {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);

    if (diffMin < 1) return "just now";
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDays = Math.floor(diffHr / 24);
    return `${diffDays}d ago`;
  } catch {
    return "unknown";
  }
}
