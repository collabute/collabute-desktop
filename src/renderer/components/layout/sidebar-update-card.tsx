/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD
 *
 *    0ms   card mounts
 *  150ms   card fades in, scale 0.96 → 1.0
 *  300ms   content fully visible
 * ───────────────────────────────────────────────────────── */

import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { ArrowDown01Icon, ArrowUp01Icon, CheckmarkCircle01Icon, Package01Icon } from "@hugeicons/core-free-icons";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { cn } from "../../lib/utils";
import type { UpdateStatus as UpdateStatusType } from "../../../shared/types";

const TIMING = {
  cardAppear: 150,
};

const CARD = {
  initialScale: 0.96,
  finalScale: 1,
  initialOpacity: 0,
  finalOpacity: 1,
  spring: { type: "spring" as const, stiffness: 400, damping: 30 },
};

interface SidebarUpdateCardProps {
  status: UpdateStatusType;
  onDownload: () => void;
  onInstall: () => void;
}

export function SidebarUpdateCard({
  status,
  onDownload,
  onInstall,
}: SidebarUpdateCardProps) {
  const [stage, setStage] = useState(0);

  useEffect(() => {
    setStage(0);
    const t = setTimeout(() => setStage(1), TIMING.cardAppear);
    return () => clearTimeout(t);
  }, []);

  const progress = Math.min(100, Math.max(0, status.progress ?? 0));
  const versionLabel =
    status.version != null
      ? `v${status.version} available`
      : "New version available";

  return (
    <motion.div
      initial={{
        opacity: CARD.initialOpacity,
        scale: CARD.initialScale,
      }}
      animate={{
        opacity: stage >= 1 ? CARD.finalOpacity : CARD.initialOpacity,
        scale: stage >= 1 ? CARD.finalScale : CARD.initialScale,
      }}
      transition={CARD.spring}
      className={cn(
        "relative overflow-hidden rounded-lg",
        "border border-sidebar-border",
        "bg-gradient-to-br from-primary/8 via-sidebar-accent to-accent/5",
        "ring-1 ring-primary/10"
      )}
    >
      {/* Left accent bar — distinct from integration cards (no left bar) */}
      <div className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-primary to-accent" />

      <div className="pl-4 pr-3 py-3 space-y-3">
        {/* Header: icon + label */}
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
            {status.status === "downloaded" ? (
              <HugeiconsIcon icon={CheckmarkCircle01Icon} className="h-4 w-4" weight="fill" />
            ) : status.status === "downloading" ? (
              <HugeiconsIcon icon={Package01Icon} className="h-4 w-4" weight="duotone" />
            ) : (
              <HugeiconsIcon icon={ArrowDown01Icon} className="h-4 w-4" weight="bold" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium uppercase tracking-wider text-primary/90">
              Update
            </p>
            <p className="text-sm font-semibold text-sidebar-foreground truncate">
              {status.status === "available" && versionLabel}
              {status.status === "downloading" && "Downloading…"}
              {status.status === "downloaded" && "Ready to install"}
            </p>
          </div>
        </div>

        {/* Content by state */}
        {status.status === "available" && (
          <button
            onClick={onDownload}
            className={cn(
              "w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg",
              "text-sm font-medium",
              "bg-primary text-primary-foreground",
              "hover:bg-primary/90 active:scale-[0.98] transition-all"
            )}
          >
            <HugeiconsIcon icon={ArrowDown01Icon} className="h-4 w-4" weight="bold" />
            Download update
          </button>
        )}

        {status.status === "downloading" && (
          <div className="space-y-1.5">
            <div className="h-1.5 bg-sidebar-border/80 rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-primary rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
                transition={{ type: "tween", duration: 0.3 }}
              />
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              {progress.toFixed(0)}% complete
            </p>
          </div>
        )}

        {status.status === "downloaded" && (
          <button
            onClick={onInstall}
            className={cn(
              "w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg",
              "text-sm font-medium",
              "bg-success text-success-foreground",
              "hover:bg-success/90 active:scale-[0.98] transition-all"
            )}
          >
            <HugeiconsIcon icon={ArrowUp01Icon} className="h-4 w-4" weight="bold" />
            Restart to update
          </button>
        )}
      </div>
    </motion.div>
  );
}
