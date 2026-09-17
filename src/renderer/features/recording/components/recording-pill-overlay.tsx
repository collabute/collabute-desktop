import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Cancel01Icon,
  BubbleChatQuestionIcon,
  PauseIcon,
  PlayIcon,
  StopIcon,
  VerticalResizeIcon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { LiveCue, LiveCueViewState, RecordingState } from "@shared/types";
import { useThrottledAudioLevel } from "@renderer/features/recording/hooks/use-throttled-audio-level";
import { formatRecordingDuration } from "@renderer/features/recording/lib/recording-format";
import {
  INTENT_TONE,
  KIND_DISPLAY,
} from "@renderer/features/meetings/lib/meeting-action-display";
import { liveCueSuccessLabel, visibleCueQuote } from "@shared/lib/live-cues";
import { cn } from "@renderer/lib/utils";

const BAR_WEIGHTS = [0.75, 1, 0.9, 0.82, 0.95, 0.72];
const EMPTY_CUE_STATE: LiveCueViewState = {
  cue: null,
  canRequestCatchUp: false,
  feedback: null,
};

const CHROME_BUTTON =
  "ui-button ui-focus-target no-drag flex h-5 w-5 items-center justify-center rounded-[calc(var(--radius)-2px)] text-foreground/85 hover:bg-muted hover:text-foreground disabled:opacity-50";

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function cueEyebrow(cue: LiveCue): string | null {
  if (cue.kind === "capture" && cue.action) {
    return KIND_DISPLAY[cue.action.proposal.kind]?.label ?? null;
  }
  return null;
}

function cueDismissLabel(cue: LiveCue): string {
  return cue.kind === "capture" ? "Dismiss" : "Not now";
}

function cueStatusLabel(cue: LiveCue): string {
  if (cue.kind === "capture") return cueEyebrow(cue) ?? "Capture";
  if (cue.kind === "health") return "Recording";
  if (cue.kind === "coach") return "Asked of you";
  return "What you missed";
}

export function RecordingPillOverlay() {
  const [recording, setRecording] = useState<RecordingState | null>(null);
  const [rawAudioLevel, setRawAudioLevel] = useState(0);
  const [chromeBusy, setChromeBusy] = useState(false);
  const [cueBusy, setCueBusy] = useState(false);
  const [cueState, setCueState] = useState<LiveCueViewState>(EMPTY_CUE_STATE);
  const [localFeedback, setLocalFeedback] = useState<
    LiveCueViewState["feedback"]
  >(null);

  const audioLevel = useThrottledAudioLevel(rawAudioLevel, 30);
  const isVisible =
    recording?.status === "recording" ||
    recording?.status === "paused" ||
    recording?.status === "starting";
  const isPaused = recording?.status === "paused";
  const cue = cueState.cue;
  const isExpanded = Boolean(cue);

  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";

    void window.collabute.recording
      .getState()
      .then(setRecording)
      .catch(() => {
        // Overlay can hydrate before the recording session is ready.
      });
    void window.collabute.liveCues.getState().then(setCueState).catch(() => {
      setCueState(EMPTY_CUE_STATE);
    });

    const unsubState = window.collabute.recording.onStateChanged((state) => {
      setRecording(state);
    });
    const unsubAudio = window.collabute.recording.onAudioLevel((level) => {
      setRawAudioLevel(level);
    });
    const unsubCues = window.collabute.liveCues.onChanged((state) => {
      setCueState(state);
      setLocalFeedback(null);
    });

    return () => {
      unsubState();
      unsubAudio();
      unsubCues();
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
    if (!recording || chromeBusy) return;
    setChromeBusy(true);
    try {
      if (recording.status === "paused") {
        await window.collabute.recording.resume();
      } else if (recording.status === "recording") {
        await window.collabute.recording.pause();
      }
    } finally {
      setChromeBusy(false);
    }
  };

  const handleStop = async () => {
    if (chromeBusy) return;
    setChromeBusy(true);
    try {
      await window.collabute.recording.stop();
    } finally {
      setChromeBusy(false);
    }
  };

  const handleDismissPill = async () => {
    await window.collabute.ui.dismissRecordingPill();
  };

  const handleDismissCue = useCallback(async () => {
    setLocalFeedback(null);
    const next = await window.collabute.liveCues.dismiss();
    setCueState(next);
  }, []);

  const handleDispatch = async () => {
    if (cueBusy || !cue?.verb || !cue.action) return;
    setCueBusy(true);
    try {
      const result = await window.collabute.liveCues.dispatch();
      if (!result.success) {
        setLocalFeedback({
          tone: "error",
          message: result.error?.trim() || "Couldn't complete the action",
        });
        return;
      }
      setLocalFeedback({
        tone: "success",
        message: liveCueSuccessLabel(cue.action.proposal.kind),
      });
      window.setTimeout(() => {
        void window.collabute.liveCues.dismiss(false).then(setCueState);
      }, 700);
    } finally {
      setCueBusy(false);
    }
  };

  const handleCatchUp = async () => {
    const next = await window.collabute.liveCues.requestCatchUp();
    setCueState(next);
  };

  useEffect(() => {
    if (!cue) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || cueBusy) return;
      event.preventDefault();
      void handleDismissCue();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cue, cueBusy, handleDismissCue]);

  const setCollapseHeld = (held: boolean) => {
    if (held && (!cue || cue.holdsUntilAction)) return;
    void window.collabute.liveCues.setCollapseHeld(held);
  };

  useEffect(() => {
    if (cue) return;
    void window.collabute.liveCues.setCollapseHeld(false);
  }, [cue]);

  if (!isVisible) {
    return null;
  }

  const reduceMotion = prefersReducedMotion();
  const feedback = localFeedback ?? cueState.feedback;
  const elapsed = formatRecordingDuration(recording?.elapsedSeconds ?? 0);

  return (
    <div
      className={cn(
        "flex h-full w-full flex-col overflow-hidden rounded-[14px] border border-border bg-popover text-foreground shadow-[var(--shadow-floating)]"
      )}
      onPointerEnter={() => {
        if (isExpanded) setCollapseHeld(true);
      }}
      onPointerLeave={() => setCollapseHeld(false)}
    >
      <div className="drag-region flex h-[28px] shrink-0 items-center gap-0.5 px-1">
        <div
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[calc(var(--radius)-2px)] text-foreground/85"
          title="Drag"
        >
          <HugeiconsIcon icon={VerticalResizeIcon} className="h-3 w-3" weight="bold" />
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <div
            className="no-drag flex h-5 shrink-0 items-end gap-0.5 rounded-[calc(var(--radius)-2px)] border border-border bg-muted px-1.5"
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
          <span
            className="shrink-0 tabular-nums text-[10px] font-medium leading-none text-muted-foreground"
            aria-label={`Recording ${elapsed}`}
          >
            {elapsed}
          </span>
        </div>

        {cueState.canRequestCatchUp && !isExpanded ? (
          <button
            type="button"
            className={CHROME_BUTTON}
            title="What you missed"
            aria-label="What you missed"
            onClick={() => {
              void handleCatchUp();
            }}
          >
            <HugeiconsIcon icon={BubbleChatQuestionIcon} className="h-3 w-3" />
          </button>
        ) : null}

        <button
          type="button"
          className={CHROME_BUTTON}
          title={isPaused ? "Resume recording" : "Pause recording"}
          onClick={handlePauseResume}
          disabled={chromeBusy || recording?.status === "starting"}
        >
          {isPaused ? (
            <HugeiconsIcon icon={PlayIcon} className="h-3 w-3" weight="fill" />
          ) : (
            <HugeiconsIcon icon={PauseIcon} className="h-3 w-3" weight="fill" />
          )}
        </button>

        <button
          type="button"
          className={cn(
            CHROME_BUTTON,
            "bg-destructive text-destructive-foreground hover:bg-destructive hover:brightness-110 hover:text-destructive-foreground"
          )}
          title="Stop recording"
          onClick={handleStop}
          disabled={chromeBusy}
        >
          <HugeiconsIcon icon={StopIcon} className="h-3 w-3" weight="fill" />
        </button>

        <button
          type="button"
          className={CHROME_BUTTON}
          title="Hide pill for this recording"
          aria-label="Hide pill for this recording"
          onClick={handleDismissPill}
        >
          <HugeiconsIcon icon={Cancel01Icon} className="h-2.5 w-2.5" weight="bold" />
        </button>
      </div>

      <AnimatePresence>
        {cue ? (
          <motion.div
            key={cue.id}
            className="no-drag flex min-h-0 flex-1 flex-col px-2.5 pb-2"
            role="status"
            aria-live="polite"
            aria-label={cueStatusLabel(cue)}
            initial={
              reduceMotion ? false : { opacity: 0, filter: "blur(10px)", y: -6 }
            }
            animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, filter: "blur(8px)" }}
            transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
            onFocusCapture={() => setCollapseHeld(true)}
          >
            <LiveCueBody
              cue={cue}
              feedback={feedback}
              isSubmitting={cueBusy}
              onDispatch={() => {
                void handleDispatch();
              }}
              onDismiss={() => {
                void handleDismissCue();
              }}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function LiveCueBody({
  cue,
  feedback,
  isSubmitting,
  onDispatch,
  onDismiss,
}: {
  cue: LiveCue;
  feedback: LiveCueViewState["feedback"];
  isSubmitting: boolean;
  onDispatch: () => void;
  onDismiss: () => void;
}) {
  const quote = visibleCueQuote(cue);
  const showActions = feedback?.tone !== "success";
  const showVerb = showActions && Boolean(cue.verb);
  const eyebrow = cueEyebrow(cue);
  const kindDisplay = cue.action
    ? KIND_DISPLAY[cue.action.proposal.kind]
    : null;
  const tone = cue.action ? INTENT_TONE[cue.action.intent] : null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-0 flex-1 gap-2">
        {tone ? (
          <span
            className={cn(
              "mt-1 w-0.5 shrink-0 self-stretch rounded-full",
              tone.dot
            )}
            aria-hidden="true"
          />
        ) : (
          <div
            className="mt-1 h-7 w-px shrink-0 rounded-full border-l border-dashed border-border"
            aria-hidden="true"
          />
        )}
        <div className="min-w-0 flex-1">
          {eyebrow ? (
            <p
              className={cn(
                "text-[10px] font-semibold uppercase tracking-widest",
                tone?.text ?? "text-muted-foreground"
              )}
            >
              {eyebrow}
            </p>
          ) : null}
          <p
            className={cn(
              "line-clamp-2 text-[12px] font-semibold leading-tight text-foreground",
              eyebrow && "mt-0.5"
            )}
          >
            {cue.title}
          </p>
          {quote ? (
            <p className="mt-0.5 line-clamp-2 text-[11px] italic leading-tight text-muted-foreground">
              “{quote}”
            </p>
          ) : null}
          {cue.lines?.map((line) => (
            <p
              key={line}
              className="mt-0.5 truncate text-[11px] leading-tight text-muted-foreground"
            >
              {line}
            </p>
          ))}
          {cue.footnote ? (
            <p className="mt-0.5 truncate text-[11px] leading-tight text-muted-foreground">
              {cue.footnote}
            </p>
          ) : null}
          {feedback ? (
            <p
              className={cn(
                "mt-0.5 text-[10px] leading-tight",
                feedback.tone === "error" ? "text-destructive" : "text-emerald-400"
              )}
            >
              {feedback.message}
            </p>
          ) : null}
        </div>
      </div>

      {showActions ? (
        <div className="mt-2 flex items-center justify-end gap-1.5">
          {showVerb ? (
            <button
              type="button"
              className={cn(
                "ui-button ui-focus-target inline-flex h-6 items-center rounded-lg border px-2.5 text-[11px] font-semibold disabled:cursor-not-allowed disabled:opacity-70",
                kindDisplay?.buttonClass ??
                  "border-border bg-muted/60 text-foreground hover:bg-muted"
              )}
              onClick={onDispatch}
              disabled={isSubmitting}
            >
              {isSubmitting ? "Working…" : cue.verb}
            </button>
          ) : null}
          <button
            type="button"
            className="ui-button ui-focus-target inline-flex h-6 items-center rounded-lg border border-border bg-muted/60 px-2.5 text-[11px] font-medium text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-70"
            onClick={onDismiss}
            disabled={isSubmitting}
          >
            {cueDismissLabel(cue)}
          </button>
        </div>
      ) : null}
    </div>
  );
}
