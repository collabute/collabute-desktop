import { useCallback, useEffect, useState } from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type Transition,
} from "framer-motion";
import {
  AlertCircleIcon,
  Download04Icon,
  RefreshIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";
import { useElementHeight } from "@renderer/hooks/use-element-height";
import { useUpdateStatus } from "@renderer/features/settings/hooks/use-update-status";
import { useIsRecording } from "@renderer/features/recording/hooks/use-is-recording";
import {
  UpdateProgress,
  getDownloadPercent,
} from "@renderer/features/settings/components/update-progress";
import type { UpdateStatus } from "@shared/types";

/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD (matches --motion-* / --ease-settle)
 *
 *    0ms   update found: container grows from 0 to row height
 *  240ms   row settled, fully opaque
 *  click   row fades out (120ms), progress fades/rises in (180ms)
 *          while the container morphs to the new height (240ms)
 *  tick    progress fill eases to each new value (240ms)
 * ───────────────────────────────────────────────────────── */

const EASE_SETTLE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const MOTION = { fast: 0.12, normal: 0.18, slow: 0.24 };

// Inset: the collapsing container clips anything drawn outside the row.
const INTERACTIVE_FOCUS =
  "outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring/50";
const RECORDING_BLOCKED_HINT = "Available after your recording ends";

function isVisibleInSidebar(status: UpdateStatus): boolean {
  switch (status.status) {
    case "available":
    case "downloading":
    case "downloaded":
      return true;
    case "error":
      return status.failedAction !== "check";
    default:
      return false;
  }
}

function formatVersion(version: string | undefined): string {
  return version ? `v${version}` : "update";
}

export function SidebarUpdateButton() {
  const { status, download, install } = useUpdateStatus();
  const isRecording = useIsRecording();
  const shouldReduceMotion = useReducedMotion() ?? false;
  const [contentRef, contentHeight] = useElementHeight<HTMLDivElement>();
  const [isRestarting, setIsRestarting] = useState(false);

  // macOS can report install failures after `install()` has resolved.
  useEffect(() => {
    if (status.status === "error") setIsRestarting(false);
  }, [status.status]);

  const handleRestart = useCallback(async () => {
    setIsRestarting(true);
    const result = await install();
    // On success the app quits; only a refused or failed install returns here.
    if (!result.success) setIsRestarting(false);
  }, [install]);

  const containerTransition: Transition = shouldReduceMotion
    ? { duration: 0 }
    : {
        height: { duration: MOTION.slow, ease: EASE_SETTLE },
        opacity: { duration: MOTION.normal, ease: "easeOut" },
      };

  const stateTransition: Transition = {
    duration: shouldReduceMotion ? 0 : MOTION.normal,
    ease: EASE_SETTLE,
  };

  return (
    <AnimatePresence initial={false}>
      {isVisibleInSidebar(status) && (
        <motion.div
          key="sidebar-update"
          className="overflow-hidden"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: contentHeight, opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={containerTransition}
        >
          {/* Bottom padding lives inside so the gap collapses with the row. */}
          <div ref={contentRef} className="pb-3">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={status.status}
                initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{
                  opacity: 0,
                  transition: { duration: shouldReduceMotion ? 0 : MOTION.fast },
                }}
                transition={stateTransition}
              >
                {status.status === "available" && (
                  <button
                    type="button"
                    onClick={() => void download()}
                    aria-label={`Download Collabute ${formatVersion(status.version)}`}
                    className={cn(
                      "group w-full flex items-center gap-2 px-2 py-1.5 rounded-lg",
                      "text-base text-muted-foreground hover:text-foreground transition-colors",
                      INTERACTIVE_FOCUS
                    )}
                  >
                    <HugeiconsIcon icon={Download04Icon} className="w-4 h-4 shrink-0" />
                    <span className="truncate">New version</span>
                    <span
                      className={cn(
                        "ml-auto shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium",
                        "bg-accent text-accent-foreground shadow-sm",
                        "transition-[filter,transform] duration-[var(--motion-fast)]",
                        "group-hover:brightness-110 group-active:scale-95"
                      )}
                    >
                      Update
                    </span>
                  </button>
                )}

                {status.status === "downloading" && (
                  <div className="px-2 py-1.5 space-y-2">
                    <div className="flex items-center gap-2 text-base text-sidebar-foreground">
                      <HugeiconsIcon
                        icon={Download04Icon}
                        className="w-4 h-4 shrink-0 text-accent"
                      />
                      <span className="truncate">
                        Downloading {formatVersion(status.version)}
                      </span>
                      {status.totalBytes > 0 && (
                        <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">
                          {getDownloadPercent(status)}%
                        </span>
                      )}
                    </div>
                    <UpdateProgress status={status} />
                  </div>
                )}

                {status.status === "downloaded" && (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => void handleRestart()}
                      disabled={isRecording || isRestarting}
                      aria-describedby="sidebar-update-hint"
                      className={cn(
                        "w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg",
                        "text-base font-medium bg-accent text-accent-foreground shadow-sm",
                        "hover:brightness-110 active:scale-[0.98]",
                        "transition-[filter,transform,opacity] duration-[var(--motion-fast)]",
                        "disabled:pointer-events-none disabled:opacity-50",
                        INTERACTIVE_FOCUS
                      )}
                    >
                      <HugeiconsIcon
                        icon={RefreshIcon}
                        className={cn(
                          "w-4 h-4",
                          isRestarting && "animate-spin motion-reduce:animate-none"
                        )}
                      />
                      {isRestarting ? "Restarting…" : "Restart to update"}
                    </button>
                    <p
                      id="sidebar-update-hint"
                      className="px-2 text-xs text-muted-foreground truncate"
                    >
                      {isRecording
                        ? RECORDING_BLOCKED_HINT
                        : `${formatVersion(status.version)} is ready to install`}
                    </p>
                  </div>
                )}

                {status.status === "error" && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 px-2 py-1.5 text-base text-destructive"
                  >
                    <HugeiconsIcon icon={AlertCircleIcon} className="w-4 h-4 shrink-0" />
                    <span className="truncate" title={status.error.message}>
                      Update failed
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void (status.failedAction === "install"
                          ? handleRestart()
                          : download())
                      }
                      disabled={status.failedAction === "install" && isRecording}
                      title={
                        status.failedAction === "install" && isRecording
                          ? RECORDING_BLOCKED_HINT
                          : status.error.message
                      }
                      className={cn(
                        "ml-auto shrink-0 rounded-full border border-border px-2.5 py-0.5",
                        "text-xs font-medium text-sidebar-foreground",
                        "hover:bg-sidebar-accent transition-colors duration-[var(--motion-fast)]",
                        "disabled:pointer-events-none disabled:opacity-50",
                        INTERACTIVE_FOCUS
                      )}
                    >
                      Retry
                    </button>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
