import { useState } from "react";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import type { RecordingStatus } from "@shared/types";

const LIVE_STATUSES: ReadonlySet<RecordingStatus> = new Set([
  "recording",
  "paused",
  "stopping",
]);

interface StartNoteTakerButtonProps {
  recordingStatus: RecordingStatus;
  /** Starts the note taker. Resolves once the start attempt settles. */
  onStart: () => Promise<unknown> | void;
  /** Opens the meeting that is being recorded right now. */
  onOpenLive?: () => void;
}

/**
 * The Meetings page's way in to manual recording. While a recording runs it
 * turns into a link to that live meeting instead of a second start button.
 */
export function StartNoteTakerButton({
  recordingStatus,
  onStart,
  onOpenLive,
}: StartNoteTakerButtonProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isLive = LIVE_STATUSES.has(recordingStatus);
  const isStarting = isSubmitting || recordingStatus === "starting";

  const handleClick = async () => {
    if (isLive) {
      onOpenLive?.();
      return;
    }
    if (isStarting) return;
    setIsSubmitting(true);
    try {
      await onStart();
    } finally {
      setIsSubmitting(false);
    }
  };

  const label = isLive
    ? t("Taking notes")
    : isStarting
      ? t("Starting…")
      : t("Start note taker");

  return (
    <button
      type="button"
      onClick={() => void handleClick()}
      disabled={isStarting || (isLive && !onOpenLive)}
      aria-busy={isStarting || undefined}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-[13px] font-medium transition-colors disabled:cursor-default",
        isLive
          ? "border border-border text-foreground hover:border-foreground/25"
          : "bg-foreground text-background hover:bg-foreground/90 disabled:opacity-70"
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-2 rounded-full bg-destructive",
          (isLive || isStarting) && "animate-pulse"
        )}
      />
      {label}
    </button>
  );
}
