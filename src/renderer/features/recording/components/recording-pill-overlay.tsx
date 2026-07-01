import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Cancel01Icon, PauseIcon, PlayIcon, StopIcon, VerticalResizeIcon } from "@hugeicons/core-free-icons";
import { useEffect, useMemo, useState } from "react";
import type { RecordingState } from "@shared/types";
import { useThrottledAudioLevel } from "@renderer/features/recording/hooks/use-throttled-audio-level";
import { cn } from "@renderer/lib/utils";

const BAR_WEIGHTS = [0.75, 1, 0.9, 0.82, 0.95, 0.72];

export function RecordingPillOverlay() {
  const [recording, setRecording] = useState<RecordingState | null>(null);
  const [rawAudioLevel, setRawAudioLevel] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const audioLevel = useThrottledAudioLevel(rawAudioLevel, 30);
  const isVisible =
    recording?.status === "recording" ||
    recording?.status === "paused" ||
    recording?.status === "starting";
  const isPaused = recording?.status === "paused";

  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";

    void window.collabute.recording
      .getState()
      .then(setRecording)
      .catch(() => {
        // No-op in overlay mode if state hydrate fails briefly during startup.
      });

    const unsubState = window.collabute.recording.onStateChanged((state) => {
      setRecording(state);
    });
    const unsubAudio = window.collabute.recording.onAudioLevel((level) => {
      setRawAudioLevel(level);
    });

    return () => {
      unsubState();
      unsubAudio();
    };
  }, []);

  const bars = useMemo(() => {
    const intensity = Math.max(0.05, Math.min(1, audioLevel));
    return BAR_WEIGHTS.map((weight, index) => {
      const seed = (Date.now() / 180 + index * 23) % Math.PI;
      const pulse = 0.55 + Math.sin(seed) * 0.25;
      const height = 5 + intensity * 18 * weight * pulse;
      return Math.max(4, Math.min(22, height));
    });
  }, [audioLevel]);

  const handlePauseResume = async () => {
    if (!recording || isSubmitting) return;
    setIsSubmitting(true);
    try {
      if (recording.status === "paused") {
        await window.collabute.recording.resume();
      } else if (recording.status === "recording") {
        await window.collabute.recording.pause();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStop = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await window.collabute.recording.stop();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDismiss = async () => {
    await window.collabute.ui.dismissRecordingPill();
  };

  if (!isVisible) {
    return null;
  }

  return (
    <div
      className={cn(
        "drag-region flex h-full w-full items-center justify-between gap-0.5 rounded-[var(--radius)] border",
        "border-foreground/35 bg-background px-1 text-foreground backdrop-blur-xl",
        "shadow-[0_8px_18px_rgba(0,0,0,0.35)]"
      )}
    >
      <div
        className="flex h-5 w-5 items-center justify-center rounded-[calc(var(--radius)-2px)] text-foreground/85"
        title="Drag"
      >
        <HugeiconsIcon icon={VerticalResizeIcon} className="h-3 w-3" weight="bold" />
      </div>

      <div
        className="no-drag flex h-5 items-end gap-0.5 rounded-[calc(var(--radius)-2px)] border border-foreground/20 bg-muted px-1.5"
        aria-hidden="true"
      >
        {bars.map((height, index) => (
          <span
            key={index}
            className={cn(
              "block w-0.5 rounded-full transition-all duration-75",
              isPaused ? "bg-accent/65" : "bg-accent"
            )}
            style={{ height: Math.max(2, Math.min(8, Math.floor(height / 2))) }}
          />
        ))}
      </div>

      <button
        type="button"
        className="no-drag flex h-5 w-5 items-center justify-center rounded-[calc(var(--radius)-2px)] text-foreground/85 transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
        title={isPaused ? "Resume recording" : "Pause recording"}
        onClick={handlePauseResume}
        disabled={isSubmitting || recording?.status === "starting"}
      >
        {isPaused ? (
          <HugeiconsIcon icon={PlayIcon} className="h-3 w-3" weight="fill" />
        ) : (
          <HugeiconsIcon icon={PauseIcon} className="h-3 w-3" weight="fill" />
        )}
      </button>

      <button
        type="button"
        className="no-drag flex h-5 w-5 items-center justify-center rounded-[calc(var(--radius)-2px)] bg-destructive text-destructive-foreground transition-colors hover:brightness-110 disabled:opacity-50"
        title="Stop recording"
        onClick={handleStop}
        disabled={isSubmitting}
      >
        <HugeiconsIcon icon={StopIcon} className="h-3 w-3" weight="fill" />
      </button>

      <button
        type="button"
        className="no-drag flex h-5 w-5 items-center justify-center rounded-[calc(var(--radius)-2px)] text-foreground/80 transition-colors hover:bg-muted hover:text-foreground"
        title="Dismiss for this recording"
        onClick={handleDismiss}
      >
        <HugeiconsIcon icon={Cancel01Icon} className="h-2.5 w-2.5" weight="bold" />
      </button>
    </div>
  );
}
