import { useCallback, useEffect, useState } from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type Transition,
} from "framer-motion";
import {
  AlertCircleIcon,
  ArrowDown02Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";
import { formatByteProgress, formatBytes } from "@renderer/lib/format-bytes";
import { useElementHeight } from "@renderer/hooks/use-element-height";
import { useUpdateStatus } from "@renderer/features/settings/hooks/use-update-status";
import { useIsRecording } from "@renderer/features/recording/hooks/use-is-recording";
import { getDownloadPercent } from "@renderer/features/settings/components/update-progress";
import type { UpdateStatus } from "@shared/types";
import { t } from "@renderer/lib/i18n";

/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD (matches --motion-* / --ease-settle)
 *
 *    0ms   update found: card grows from 0 to its height, fades in
 *  240ms   card settled
 *  phase   one card for every phase, so only its contents move:
 *          text and action crossfade with a 3px lift (180ms)
 *  tick    progress ring eases to each new value (240ms)
 *  done    glyph fills with ink and swaps to a check (180ms)
 * ───────────────────────────────────────────────────────── */

const EASE_SETTLE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const MOTION = { fast: 0.12, normal: 0.18, slow: 0.24 };

const RING_SIZE = 28;
const RING_STROKE = 2;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const INTERACTIVE_FOCUS =
  "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50";
const RECORDING_BLOCKED_HINT = t("After your recording ends");

type UpdatePhase =
  | "available"
  | "downloading"
  | "downloaded"
  | "restarting"
  | "error";

interface UpdateCardContent {
  phase: UpdatePhase;
  title: string;
  detail: string;
  /** Short trailing label: a pill when actionable, plain text otherwise. */
  trailing?: string;
  action?: () => void;
  actionDisabled?: boolean;
  /** 0–1 for a determinate ring, `null` for an indeterminate spin. */
  progress: number | null;
}

function formatVersion(version: string | undefined): string {
  return version ? t("Version {version}", { version }) : t("New version");
}

function getCardContent(
  status: UpdateStatus,
  {
    isRecording,
    isRestarting,
    download,
    restart,
  }: {
    isRecording: boolean;
    isRestarting: boolean;
    download: () => void;
    restart: () => void;
  }
): UpdateCardContent | null {
  switch (status.status) {
    case "available":
      return {
        phase: "available",
        title: t("Update available"),
        detail: formatVersion(status.version),
        trailing: t("Update"),
        action: download,
        progress: 0,
      };
    case "downloading": {
      const hasTotal = status.totalBytes > 0;
      const speed =
        status.bytesPerSecond > 0
          ? t("{speed}/s", { speed: formatBytes(status.bytesPerSecond) })
          : null;
      return {
        phase: "downloading",
        title: t("Downloading update"),
        detail: hasTotal
          ? [
              formatByteProgress(status.transferredBytes, status.totalBytes),
              speed,
            ]
              .filter(Boolean)
              .join(" · ")
          : t("Starting…"),
        trailing: hasTotal
          ? t("{percent}%", { percent: getDownloadPercent(status) })
          : undefined,
        progress: hasTotal ? getDownloadPercent(status) / 100 : null,
      };
    }
    case "downloaded":
      if (isRestarting) {
        return {
          phase: "restarting",
          title: t("Restarting…"),
          detail: formatVersion(status.version),
          progress: null,
        };
      }
      return {
        phase: "downloaded",
        title: t("Ready to install"),
        detail: isRecording
          ? RECORDING_BLOCKED_HINT
          : formatVersion(status.version),
        trailing: t("Restart"),
        action: restart,
        actionDisabled: isRecording,
        progress: 1,
      };
    case "error":
      if (status.failedAction === "check") return null;
      return {
        phase: "error",
        title: t("Update failed"),
        detail: status.error.message,
        trailing: t("Retry"),
        action: status.failedAction === "install" ? restart : download,
        actionDisabled: status.failedAction === "install" && isRecording,
        progress: 0,
      };
    default:
      return null;
  }
}

function UpdateGlyph({
  phase,
  progress,
  reduceMotion,
}: {
  phase: UpdatePhase;
  progress: number | null;
  reduceMotion: boolean;
}) {
  const isError = phase === "error";
  const isDone = phase === "downloaded";
  const isIndeterminate = progress === null;
  const arcLength = isIndeterminate ? 0.28 : progress;
  const icon = isError
    ? AlertCircleIcon
    : isDone
      ? Tick02Icon
      : ArrowDown02Icon;

  return (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center rounded-full",
        isDone ? "bg-primary text-primary-foreground" : "text-foreground",
        "transition-colors duration-[var(--motion-normal)]"
      )}
      style={{ width: RING_SIZE, height: RING_SIZE }}
    >
      {!isError && !isDone && (
        <svg
          aria-hidden
          width={RING_SIZE}
          height={RING_SIZE}
          viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
          className={cn(
            "absolute inset-0 -rotate-90",
            isIndeterminate &&
              !reduceMotion &&
              "animate-spin [animation-duration:900ms]"
          )}
        >
          <circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RING_RADIUS}
            fill="none"
            strokeWidth={RING_STROKE}
            className="stroke-foreground/10"
          />
          <circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RING_RADIUS}
            fill="none"
            strokeWidth={RING_STROKE}
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={RING_CIRCUMFERENCE * (1 - arcLength)}
            className="stroke-foreground transition-[stroke-dashoffset] duration-[var(--motion-slow)] ease-[var(--ease-settle)] motion-reduce:transition-none"
          />
        </svg>
      )}
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={isError ? "error" : isDone ? "done" : "arrow"}
          className={cn(
            "grid place-items-center",
            isError && "text-destructive"
          )}
          initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.6 }}
          transition={{
            duration: reduceMotion ? 0 : MOTION.normal,
            ease: EASE_SETTLE,
          }}
        >
          <HugeiconsIcon
            icon={icon}
            size={isError ? 18 : 14}
            weight={isDone ? "bold" : undefined}
          />
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

interface SidebarUpdateButtonProps {
  /** Icon-only rendering for the collapsed sidebar. */
  isCompact?: boolean;
}

export function SidebarUpdateButton({
  isCompact = false,
}: SidebarUpdateButtonProps) {
  const { status, download, install } = useUpdateStatus();
  const isRecording = useIsRecording();
  const reduceMotion = useReducedMotion() ?? false;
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

  const content = getCardContent(status, {
    isRecording,
    isRestarting,
    download: () => void download(),
    restart: () => void handleRestart(),
  });

  const containerTransition: Transition = reduceMotion
    ? { duration: 0 }
    : {
        height: { duration: MOTION.slow, ease: EASE_SETTLE },
        opacity: { duration: MOTION.normal, ease: "easeOut" },
      };
  const swapTransition: Transition = {
    duration: reduceMotion ? 0 : MOTION.normal,
    ease: EASE_SETTLE,
  };
  const lift = reduceMotion ? 0 : 3;

  const isActionable = Boolean(content?.action && !content.actionDisabled);
  const label = content
    ? t("{title}. {detail}", { title: content.title, detail: content.detail })
    : undefined;

  return (
    <AnimatePresence initial={false}>
      {content && (
        <motion.div
          key="sidebar-update"
          className="overflow-hidden"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: contentHeight, opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={containerTransition}
        >
          {/* Bottom padding lives inside so the gap collapses with the card. */}
          <div ref={contentRef} className="pb-2">
            <button
              type="button"
              onClick={content.action}
              disabled={!isActionable}
              aria-label={label}
              title={isCompact ? label : content.detail}
              className={cn(
                "group relative flex w-full items-center rounded-2xl bg-card text-start",
                "transition-[background-color,transform] duration-[var(--motion-fast)]",
                isActionable && "hover:bg-card/70 active:scale-[0.99]",
                "disabled:cursor-default",
                isCompact ? "justify-center p-1.5" : "gap-3 py-2.5 ps-2.5 pe-3",
                INTERACTIVE_FOCUS
              )}
            >
              <UpdateGlyph
                phase={content.phase}
                progress={content.progress}
                reduceMotion={reduceMotion}
              />

              {!isCompact && (
                <>
                  <span className="relative min-w-0 flex-1">
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span
                        key={content.phase}
                        className="flex flex-col leading-tight"
                        initial={{ opacity: 0, y: lift }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -lift }}
                        transition={swapTransition}
                      >
                        <span className="truncate text-small font-medium text-foreground">
                          {content.title}
                        </span>
                        <span className="truncate text-caption tabular-nums text-muted-foreground">
                          {content.detail}
                        </span>
                      </motion.span>
                    </AnimatePresence>
                  </span>

                  <AnimatePresence mode="popLayout" initial={false}>
                    {content.trailing && (
                      <motion.span
                        key={`${content.phase}-trailing`}
                        initial={{ opacity: 0, y: lift }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -lift }}
                        transition={swapTransition}
                        className={cn(
                          "shrink-0 tabular-nums",
                          content.action
                            ? cn(
                                "inline-flex h-6 items-center rounded-full px-2.5 text-meta font-medium",
                                "transition-[filter,opacity] duration-[var(--motion-fast)]",
                                content.phase === "error"
                                  ? "bg-background text-foreground ring-1 ring-border"
                                  : "bg-primary text-primary-foreground group-hover:brightness-110",
                                content.actionDisabled && "opacity-40"
                              )
                            : "text-meta text-muted-foreground"
                        )}
                      >
                        {content.trailing}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </>
              )}
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
