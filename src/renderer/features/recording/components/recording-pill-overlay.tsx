import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Cancel01Icon,
  BubbleChatQuestionIcon,
  PauseIcon,
  PlayIcon,
  StopIcon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence, motion } from "framer-motion";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import type {
  LiveCue,
  LiveCueViewState,
  LiveHealthCode,
  LiveMomentKind,
  RecordingPillEdge,
  RecordingState,
} from "@shared/types";
import {
  isVerticalRecordingPillEdge,
  LIVE_RECAP_EMPTY,
  LIVE_RECAP_FAILED,
} from "@shared/lib/live-cues";
import { cn } from "@renderer/lib/utils";
import { isRtl, t } from "@renderer/lib/i18n";
import { formatRecordingDuration } from "@renderer/features/recording/lib/recording-format";

const DRAG_THRESHOLD_PX = 5;
const HOVER_LEAVE_MS = 160;
const PILL_COLLAPSE_MS = 420;
const EMPTY_CUE_STATE: LiveCueViewState = {
  cue: null,
  canRequestCatchUp: false,
  edge: "bottom",
};

type CueFeedback = { tone: "success" | "error"; message: string } | null;

/** Status row height (top/bottom edges) and status column width (left/right). */
const STATUS_THICKNESS = 30;
/** Controls row height, or controls column width on a side edge. */
const CONTROLS_TRACK = 26;
const TRACK_GAP = 4;
const OPEN_THICKNESS = STATUS_THICKNESS + TRACK_GAP + CONTROLS_TRACK;
/** Open length along the edge; the status sets it when it's longer. */
const OPEN_LENGTH = { horizontal: 140, vertical: 88, verticalWithCatchUp: 112 };
const STATUS_FALLBACK = {
  horizontal: { width: 112, height: STATUS_THICKNESS },
  vertical: { width: STATUS_THICKNESS, height: 56 },
} as const;

/**
 * The window is transparent and sized to the surface, so the surface carries
 * padding for the capsule's shadow (which falls down) to render unclipped.
 */
const SHADOW_ROOM = { x: 12, top: 8, bottom: 20 };
const SHADOW_ROOM_CLASS = "px-3 pt-2 pb-5";
const FLOATING_SHADOW =
  "shadow-[0_8px_20px_-8px_rgb(0_0_0/0.55),0_1px_3px_rgb(0_0_0/0.4),inset_0_0_0_1px_rgb(255_255_255/0.07)]";

const PILL_SPRING = {
  type: "spring" as const,
  stiffness: 520,
  damping: 40,
  mass: 0.72,
};

const PILL_BUTTON =
  "ui-button ui-focus-target flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground disabled:opacity-40";

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Live cues are built in main with English copy from `@shared/lib/live-cues`;
 * translate the fixed phrases here. Moment titles and recap lines come from
 * the meeting itself and stay as they are.
 */
function healthCueTitle(code: LiveHealthCode): string {
  switch (code) {
    case "no_system_audio":
      return t("Not hearing the other side");
    case "no_mic":
      return t("Not hearing your mic");
    case "calendar_ending":
      return t("Calendar ends in 2 min");
  }
}

function healthCueHint(code: LiveHealthCode): string | null {
  switch (code) {
    case "no_system_audio":
      return t("If they're talking, check system audio access");
    case "no_mic":
      return t("If you're talking, check the input device");
    default:
      return null;
  }
}

function momentLabel(kind: LiveMomentKind): string {
  switch (kind) {
    case "your_action":
      return t("For you");
    case "their_action":
      return t("They'll do");
    case "decision":
      return t("Decision");
    case "date":
      return t("Date");
    case "number":
      return t("Number");
    case "question":
      return t("Asked of you");
    case "concern":
      return t("Concern");
    case "key_point":
      return t("Key point");
  }
}

/** Accent per kind: what you owe stands out, context stays quiet. */
function momentTone(kind: LiveMomentKind): string {
  switch (kind) {
    case "your_action":
    case "question":
      return "text-[var(--tone-peach)]";
    case "decision":
      return "text-[var(--tone-mint)]";
    case "concern":
      return "text-[var(--tone-rose)]";
    default:
      return "text-muted-foreground";
  }
}

function recapLine(line: string): string {
  if (line === LIVE_RECAP_EMPTY) return t("Nothing important in the last few minutes");
  if (line === LIVE_RECAP_FAILED) return t("Couldn't catch up right now");
  return line;
}

function cueTitle(cue: LiveCue): string {
  if (cue.kind === "health" && cue.healthCode) {
    return healthCueTitle(cue.healthCode);
  }
  if (cue.kind === "recap") return t("Last few minutes");
  return cue.title;
}

function cueEyebrow(cue: LiveCue): string | null {
  if (cue.kind === "moment" && cue.momentKind) return momentLabel(cue.momentKind);
  if (cue.kind === "health") return t("Recording");
  return null;
}

/** Save is offered when there is something worth keeping. */
function canSaveCue(cue: LiveCue): boolean {
  if (cue.kind === "moment") return true;
  if (cue.kind !== "recap" || cue.pending) return false;
  return (cue.lines ?? []).some(
    (line) => line !== LIVE_RECAP_EMPTY && line !== LIVE_RECAP_FAILED
  );
}

function cueStatusLabel(cue: LiveCue): string {
  return cueEyebrow(cue) ?? cueTitle(cue);
}

function shellAlign(edge: RecordingPillEdge): string {
  if (edge === "top") return "items-start justify-center";
  if (edge === "left") return "items-center justify-start";
  if (edge === "right") return "items-center justify-end";
  return "items-end justify-center";
}

function stackAlign(edge: RecordingPillEdge): string {
  if (edge === "top") return "flex-col items-center";
  if (edge === "left") return "flex-row items-center";
  if (edge === "right") return "flex-row-reverse items-center";
  return "flex-col-reverse items-center";
}

/**
 * Reports the surface's rendered size so main can fit the window around it.
 * Callback ref: the surface mounts after recording state arrives.
 */
function useReportedSurfaceSize(
  lock: { width: number; height: number } | null
): (element: HTMLDivElement | null) => void {
  const cleanup = useRef<(() => void) | null>(null);
  const lastKey = useRef<string>("");
  const elementRef = useRef<HTMLDivElement | null>(null);
  const lockRef = useRef(lock);
  lockRef.current = lock;

  const report = useCallback(() => {
    const element = elementRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const reserved = lockRef.current;
    const width = Math.max(
      1,
      Math.ceil(Math.max(rect.width, reserved?.width ?? 0))
    );
    const height = Math.max(
      1,
      Math.ceil(Math.max(rect.height, reserved?.height ?? 0))
    );
    const key = `${width}x${height}`;
    if (key === lastKey.current) return;
    lastKey.current = key;
    void window.collabute.ui.setRecordingPillBounds({ width, height });
  }, []);

  useLayoutEffect(() => {
    report();
  }, [lock, report]);

  return useCallback(
    (element: HTMLDivElement | null) => {
      cleanup.current?.();
      cleanup.current = null;
      elementRef.current = element;
      if (!element) return;

      let frame = 0;
      const schedule = () => {
        if (frame) return;
        frame = window.requestAnimationFrame(() => {
          frame = 0;
          report();
        });
      };

      const observer = new ResizeObserver(schedule);
      observer.observe(element);
      schedule();

      cleanup.current = () => {
        observer.disconnect();
        if (frame) window.cancelAnimationFrame(frame);
      };
    },
    [report]
  );
}

/** Measures the status so the capsule can size itself around it. */
function useElementSize(fallback: { width: number; height: number }) {
  const [size, setSize] = useState(fallback);
  const [element, setElement] = useState<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!element) return;
    const measure = () => {
      const width = Math.ceil(element.offsetWidth);
      const height = Math.ceil(element.offsetHeight);
      setSize((current) =>
        current.width === width && current.height === height
          ? current
          : { width, height }
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return [size, setElement] as const;
}

/**
 * Live dot, meeting name and timer ("● Standup 27:43"). Doubles as the drag
 * handle. On a side edge it stacks: dot over minutes over seconds.
 */
function PillStatus({
  recording,
  vertical,
  measureRef,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}: {
  recording: RecordingState;
  vertical: boolean;
  measureRef: (element: HTMLDivElement | null) => void;
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
}) {
  const name = recording.meetingName?.trim() || t("Recording");
  const time = formatRecordingDuration(recording.elapsedSeconds);
  const state =
    recording.status === "paused"
      ? "Paused"
      : recording.status === "starting"
        ? "Starting"
        : recording.connection === "lost"
          ? "Lost"
          : recording.connection === "reconnecting"
            ? "Reconnecting"
            : "Recording";
  const stateLabel =
    state === "Paused"
      ? t("Paused")
      : state === "Starting"
        ? t("Starting")
        : state === "Lost"
          ? t("Not saving")
          : state === "Reconnecting"
            ? t("Reconnecting")
            : t("Recording");

  return (
    <div
      ref={measureRef}
      role="timer"
      aria-label={t("{state}: {name}, {time}", {
        state: stateLabel,
        name,
        time,
      })}
      title={`${stateLabel} · ${name}`}
      className={cn(
        "flex shrink-0 cursor-grab touch-none select-none items-center active:cursor-grabbing",
        vertical
          ? "w-[30px] flex-col gap-1.5 py-2.5"
          : "h-[30px] w-max gap-[7px] ps-3 pe-3.5"
      )}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          state === "Recording"
            ? "bg-recording motion-safe:animate-pulse"
            : state === "Paused" || state === "Reconnecting"
              ? "bg-[var(--tone-sand)]"
              : state === "Lost"
                ? "bg-[var(--tone-rose)]"
                : "bg-foreground/35"
        )}
      />
      {vertical ? (
        <span
          aria-hidden="true"
          dir="ltr"
          className="flex flex-col items-center font-mono text-micro leading-3 tabular-nums text-foreground/70"
        >
          {time.split(":").map((part, index) => (
            <span key={index}>{part}</span>
          ))}
        </span>
      ) : (
        <>
          <span
            aria-hidden="true"
            dir="auto"
            className={cn(
              "max-w-[128px] truncate text-meta font-medium leading-none",
              state === "Lost"
                ? "text-[var(--tone-rose)]"
                : state === "Reconnecting"
                  ? "text-[var(--tone-sand)]"
                  : "text-foreground"
            )}
          >
            {/* A dropped link must be visible, not only in the tooltip. */}
            {state === "Lost" || state === "Reconnecting" ? stateLabel : name}
          </span>
          <span
            aria-hidden="true"
            dir="ltr"
            className="font-mono text-meta leading-none tabular-nums text-foreground/60"
          >
            {time}
          </span>
        </>
      )}
    </div>
  );
}

function PillControl({
  index,
  open,
  reduceMotion,
  fromBelow,
  children,
  className,
  title,
  ariaLabel,
  onClick,
  disabled,
}: {
  index: number;
  open: boolean;
  reduceMotion: boolean;
  fromBelow: boolean;
  children: ReactNode;
  className?: string;
  title: string;
  ariaLabel?: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <motion.button
      data-press="none"
      type="button"
      className={cn(PILL_BUTTON, className)}
      title={title}
      aria-label={ariaLabel}
      onClick={onClick}
      disabled={disabled}
      initial={false}
      animate={{
        opacity: open ? 1 : 0,
        scale: open ? 1 : 0.7,
        x: fromBelow ? 0 : open ? 0 : isRtl() ? 6 : -6,
        y: fromBelow ? (open ? 0 : -6) : 0,
      }}
      transition={
        reduceMotion
          ? { duration: 0 }
          : { ...PILL_SPRING, delay: open ? 0.045 + index * 0.03 : 0 }
      }
    >
      {children}
    </motion.button>
  );
}

export function RecordingPillOverlay() {
  const [recording, setRecording] = useState<RecordingState | null>(null);
  const [chromeBusy, setChromeBusy] = useState(false);
  const [cueBusy, setCueBusy] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [room, setRoom] = useState(false);
  const [cueState, setCueState] = useState<LiveCueViewState>(EMPTY_CUE_STATE);
  const [feedback, setFeedback] = useState<CueFeedback>(null);
  const hoverTimer = useRef<number | null>(null);
  const roomTimer = useRef<number | null>(null);
  const hoverGeneration = useRef(0);
  const drag = useRef<{
    offsetX: number;
    offsetY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  const isVisible =
    recording?.status === "recording" ||
    recording?.status === "paused" ||
    recording?.status === "starting";
  const isPaused = recording?.status === "paused";
  const cue = cueState.cue;
  const edge = cueState.edge;
  const vertical = isVerticalRecordingPillEdge(edge);
  const reduceMotion = prefersReducedMotion();
  const [statusSize, statusRef] = useElementSize(
    vertical ? STATUS_FALLBACK.vertical : STATUS_FALLBACK.horizontal
  );
  const showCatchUp = cueState.canRequestCatchUp && !cue;
  const closedSize = vertical
    ? { width: STATUS_THICKNESS, height: statusSize.height }
    : { width: statusSize.width, height: STATUS_THICKNESS };
  const openSize = vertical
    ? {
        width: OPEN_THICKNESS,
        height: Math.max(
          statusSize.height,
          showCatchUp ? OPEN_LENGTH.verticalWithCatchUp : OPEN_LENGTH.vertical
        ),
      }
    : {
        width: Math.max(statusSize.width, OPEN_LENGTH.horizontal),
        height: OPEN_THICKNESS,
      };
  const surfaceRef = useReportedSurfaceSize(
    room
      ? {
          width: openSize.width + SHADOW_ROOM.x * 2,
          height: openSize.height + SHADOW_ROOM.top + SHADOW_ROOM.bottom,
        }
      : null
  );
  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";

    void window.collabute.recording
      .getState()
      .then(setRecording)
      .catch(() => {
        // Overlay can hydrate before the recording session is ready.
      });
    void window.collabute.liveCues
      .getState()
      .then(setCueState)
      .catch(() => {
        setCueState(EMPTY_CUE_STATE);
      });

    const unsubState = window.collabute.recording.onStateChanged((state) => {
      setRecording(state);
    });
    const unsubCues = window.collabute.liveCues.onChanged((state) => {
      setCueState((previous) => {
        if (previous.cue?.id !== state.cue?.id) setFeedback(null);
        return state;
      });
    });

    return () => {
      unsubState();
      unsubCues();
    };
  }, []);

  const openHover = useCallback(() => {
    if (hoverTimer.current !== null) {
      window.clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
    if (roomTimer.current !== null) {
      window.clearTimeout(roomTimer.current);
      roomTimer.current = null;
    }
    hoverGeneration.current += 1;
    const generation = hoverGeneration.current;
    setRoom(true);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        if (hoverGeneration.current === generation) {
          setHovered(true);
        }
      });
    });
  }, []);

  const closeHoverSoon = useCallback(() => {
    if (hoverTimer.current !== null) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => {
      hoverTimer.current = null;
      hoverGeneration.current += 1;
      setHovered(false);
      if (roomTimer.current !== null) window.clearTimeout(roomTimer.current);
      roomTimer.current = window.setTimeout(
        () => {
          roomTimer.current = null;
          setRoom(false);
        },
        reduceMotion ? 0 : PILL_COLLAPSE_MS
      );
    }, HOVER_LEAVE_MS);
  }, [reduceMotion]);

  useEffect(() => {
    if (isVisible) return;
    hoverGeneration.current += 1;
    setHovered(false);
    setRoom(false);
  }, [isVisible]);

  useEffect(
    () => () => {
      if (hoverTimer.current !== null) window.clearTimeout(hoverTimer.current);
      if (roomTimer.current !== null) window.clearTimeout(roomTimer.current);
    },
    []
  );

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
    setFeedback(null);
    const next = await window.collabute.liveCues.dismiss();
    setCueState(next);
  }, []);

  const handleSaveCue = async () => {
    if (cueBusy || !cue || !canSaveCue(cue)) return;
    const savedId = cue.id;
    setCueBusy(true);
    try {
      const label = cue.momentKind ? momentLabel(cue.momentKind) : undefined;
      const result = await window.collabute.liveCues
        .save(label)
        .catch(() => ({ success: false }));
      if (!result.success) {
        setFeedback({ tone: "error", message: t("Couldn't save to notes") });
        return;
      }
      setFeedback({ tone: "success", message: t("Saved to notes") });
      window.setTimeout(() => {
        void window.collabute.liveCues.getState().then((state) => {
          if (state.cue?.id !== savedId) return;
          void handleDismissCue();
        });
      }, 900);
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
    if (held && !cue) return;
    void window.collabute.liveCues.setCollapseHeld(held);
  };

  useEffect(() => {
    if (cue) return;
    void window.collabute.liveCues.setCollapseHeld(false);
  }, [cue]);

  const onCapsulePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    drag.current = {
      offsetX: event.clientX,
      offsetY: event.clientY,
      originX: event.screenX,
      originY: event.screenY,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onCapsulePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const session = drag.current;
    if (!session) return;
    const delta = Math.hypot(
      event.screenX - session.originX,
      event.screenY - session.originY
    );
    if (!session.moved && delta < DRAG_THRESHOLD_PX) return;
    session.moved = true;
    void window.collabute.ui.dragRecordingPill({
      x: event.screenX - session.offsetX,
      y: event.screenY - session.offsetY,
    });
  };

  const onCapsulePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const session = drag.current;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (session?.moved) {
      void window.collabute.ui.snapRecordingPill();
    }
  };

  if (!isVisible || !recording) {
    return null;
  }

  const controlTransition = reduceMotion ? { duration: 0 } : PILL_SPRING;

  return (
    // The capsule is always dark, so its tokens are too, whatever the app theme.
    <div
      data-theme="dark"
      className={cn("flex h-full w-full overflow-visible", shellAlign(edge))}
    >
      <div ref={surfaceRef} className={cn("flex shrink-0", SHADOW_ROOM_CLASS)}>
        <div
          className={cn("inline-flex w-max shrink-0 gap-2", stackAlign(edge))}
          onPointerEnter={() => {
            if (cue) setCollapseHeld(true);
            openHover();
          }}
          onPointerLeave={() => {
            setCollapseHeld(false);
            closeHoverSoon();
          }}
        >
          {/* Clips a box laid out at the open size, anchored to the screen
              edge, so opening reveals the controls without reflowing. */}
          <motion.div
            className={cn(
              "flex shrink-0 overflow-hidden bg-card text-foreground",
              FLOATING_SHADOW,
              vertical ? "flex-row items-center" : "flex-col items-center",
              edge === "bottom" && "justify-end",
              edge === "top" && "justify-start",
              edge === "left" && "justify-start",
              edge === "right" && "justify-end"
            )}
            initial={false}
            animate={{
              width: hovered ? openSize.width : closedSize.width,
              height: hovered ? openSize.height : closedSize.height,
              borderRadius: hovered ? 20 : STATUS_THICKNESS / 2,
            }}
            transition={controlTransition}
          >
            <div
              className={cn(
                "flex shrink-0 items-center",
                edge === "bottom" && "flex-col-reverse",
                edge === "top" && "flex-col",
                edge === "left" && "flex-row",
                edge === "right" && "flex-row-reverse"
              )}
              style={{
                width: openSize.width,
                height: openSize.height,
                gap: TRACK_GAP,
              }}
            >
              <PillStatus
                recording={recording}
                vertical={vertical}
                measureRef={statusRef}
                onPointerDown={onCapsulePointerDown}
                onPointerMove={onCapsulePointerMove}
                onPointerUp={onCapsulePointerUp}
              />

              <div
                className={cn(
                  "flex shrink-0 items-center justify-center gap-1",
                  vertical ? "flex-col" : "flex-row"
                )}
                style={
                  vertical
                    ? { width: CONTROLS_TRACK }
                    : { height: CONTROLS_TRACK }
                }
              >
                {showCatchUp ? (
                  <PillControl
                    index={0}
                    open={hovered}
                    reduceMotion={reduceMotion}
                    fromBelow={!vertical}
                    title={t("Catch me up")}
                    ariaLabel={t("Catch me up")}
                    onClick={() => {
                      void handleCatchUp();
                    }}
                  >
                    <HugeiconsIcon
                      icon={BubbleChatQuestionIcon}
                      className="h-3 w-3"
                    />
                  </PillControl>
                ) : null}
                <PillControl
                  index={showCatchUp ? 1 : 0}
                  open={hovered}
                  reduceMotion={reduceMotion}
                  fromBelow={!vertical}
                  title={
                    isPaused ? t("Resume recording") : t("Pause recording")
                  }
                  onClick={handlePauseResume}
                  disabled={chromeBusy || recording.status === "starting"}
                >
                  {isPaused ? (
                    <HugeiconsIcon
                      icon={PlayIcon}
                      className="h-3 w-3"
                      weight="fill"
                    />
                  ) : (
                    <HugeiconsIcon
                      icon={PauseIcon}
                      className="h-3 w-3"
                      weight="fill"
                    />
                  )}
                </PillControl>
                <PillControl
                  index={showCatchUp ? 2 : 1}
                  open={hovered}
                  reduceMotion={reduceMotion}
                  fromBelow={!vertical}
                  className="text-recording hover:bg-recording/15 hover:text-recording"
                  title={t("Stop recording")}
                  onClick={handleStop}
                  // Stop only applies once recording; a start in progress
                  // would refuse it and then begin recording anyway.
                  disabled={chromeBusy || recording.status === "starting"}
                >
                  <HugeiconsIcon
                    icon={StopIcon}
                    className="h-3 w-3"
                    weight="fill"
                  />
                </PillControl>
                <PillControl
                  index={showCatchUp ? 3 : 2}
                  open={hovered}
                  reduceMotion={reduceMotion}
                  fromBelow={!vertical}
                  title={t("Hide pill for this recording")}
                  ariaLabel={t("Hide pill for this recording")}
                  onClick={handleDismissPill}
                >
                  <HugeiconsIcon
                    icon={Cancel01Icon}
                    className="h-2.5 w-2.5"
                    weight="bold"
                  />
                </PillControl>
              </div>
            </div>
          </motion.div>

          <AnimatePresence>
            {cue ? (
              <motion.div
                key={cue.id}
                className={cn(
                  "max-w-[300px] whitespace-normal rounded-[22px] bg-card px-4 py-2.5 text-foreground",
                  FLOATING_SHADOW
                )}
                role="status"
                aria-live="polite"
                aria-label={cueStatusLabel(cue)}
                initial={
                  reduceMotion
                    ? false
                    : {
                        opacity: 0,
                        filter: "blur(6px)",
                        scale: 0.94,
                        ...(edge === "left"
                          ? { x: -8 }
                          : edge === "right"
                            ? { x: 8 }
                            : edge === "top"
                              ? { y: -8 }
                              : { y: 8 }),
                      }
                }
                animate={{
                  opacity: 1,
                  filter: "blur(0px)",
                  scale: 1,
                  x: 0,
                  y: 0,
                }}
                exit={
                  reduceMotion
                    ? undefined
                    : { opacity: 0, filter: "blur(4px)", scale: 0.97 }
                }
                transition={controlTransition}
              >
                <LiveCueBody
                  cue={cue}
                  feedback={feedback}
                  isSubmitting={cueBusy}
                  onSave={() => {
                    void handleSaveCue();
                  }}
                  onDismiss={() => {
                    void handleDismissCue();
                  }}
                />
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function LiveCueBody({
  cue,
  feedback,
  isSubmitting,
  onSave,
  onDismiss,
}: {
  cue: LiveCue;
  feedback: CueFeedback;
  isSubmitting: boolean;
  onSave: () => void;
  onDismiss: () => void;
}) {
  const eyebrow = cueEyebrow(cue);
  const detail =
    cue.kind === "health" && cue.healthCode
      ? healthCueHint(cue.healthCode)
      : cue.kind === "moment"
        ? cue.footnote?.trim() || null
        : null;
  const lines = cue.kind === "recap" ? (cue.lines ?? []).map(recapLine) : [];
  const saved = feedback?.tone === "success";
  const showSave = !saved && canSaveCue(cue);

  return (
    <div className="flex flex-col items-center gap-1 text-center">
      {eyebrow ? (
        <p
          className={cn(
            "text-micro font-semibold uppercase tracking-wide",
            cue.momentKind ? momentTone(cue.momentKind) : "text-muted-foreground"
          )}
        >
          {eyebrow}
        </p>
      ) : null}
      <p
        dir="auto"
        className="line-clamp-3 text-small font-medium leading-snug text-foreground"
      >
        {cueTitle(cue)}
      </p>
      {detail ? (
        <p
          dir="auto"
          className="line-clamp-1 text-caption leading-snug text-muted-foreground"
        >
          {detail}
        </p>
      ) : null}
      {cue.kind === "recap" ? (
        cue.pending ? (
          <p className="text-caption text-muted-foreground">
            {t("Catching up…")}
          </p>
        ) : (
          <ul className="flex flex-col gap-0.5 text-start">
            {lines.map((line, index) => (
              <li
                key={`${index}:${line}`}
                dir="auto"
                className="line-clamp-2 text-caption leading-snug text-muted-foreground"
              >
                {lines.length > 1 ? `• ${line}` : line}
              </li>
            ))}
          </ul>
        )
      ) : null}
      {feedback ? (
        <p
          className={cn(
            "text-micro",
            feedback.tone === "error"
              ? "text-[var(--tone-rose)]"
              : "text-[var(--tone-mint)]"
          )}
        >
          {feedback.message}
        </p>
      ) : null}
      {!saved && !cue.pending ? (
        <div className="flex items-center justify-center gap-1.5 pt-1">
          {showSave ? (
            <button
              type="button"
              className="ui-button ui-focus-target inline-flex h-6 items-center rounded-full border border-foreground/20 bg-foreground/10 px-2.5 text-caption font-semibold text-foreground hover:bg-foreground/15 disabled:opacity-70"
              onClick={onSave}
              disabled={isSubmitting}
              title={t("Add to this meeting's notes")}
            >
              {isSubmitting ? t("Saving…") : t("Save to notes")}
            </button>
          ) : null}
          <button
            type="button"
            className="ui-button ui-focus-target inline-flex h-6 items-center rounded-full border border-foreground/15 bg-transparent px-2.5 text-caption font-medium text-foreground/80 hover:bg-foreground/10"
            onClick={onDismiss}
            disabled={isSubmitting}
          >
            {t("Dismiss")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
