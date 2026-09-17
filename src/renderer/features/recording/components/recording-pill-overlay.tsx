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
  RecordingPillEdge,
  RecordingState,
} from "@shared/types";
import {
  INTENT_TONE,
  KIND_DISPLAY,
} from "@renderer/features/meetings/lib/meeting-action-display";
import {
  isVerticalRecordingPillEdge,
  liveCueSuccessLabel,
  visibleCueQuote,
} from "@shared/lib/live-cues";
import { cn } from "@renderer/lib/utils";

const WAVE_BARS = 9;
const WAVE_BAR = 3;
const WAVE_GAP = 3;
const WAVE_MIN = 3;
const WAVE_MAX = 20;
const WAVE_SPAN = WAVE_BARS * WAVE_BAR + (WAVE_BARS - 1) * WAVE_GAP;
const DRAG_THRESHOLD_PX = 5;
const HOVER_LEAVE_MS = 160;
const PILL_COLLAPSE_MS = 420;
const EMPTY_CUE_STATE: LiveCueViewState = {
  cue: null,
  canRequestCatchUp: false,
  feedback: null,
  edge: "bottom",
};

const PILL_ROOM = {
  horizontal: { width: 180, height: 48 },
  vertical: { width: 48, height: 180 },
} as const;

const PILL_SPRING = {
  type: "spring" as const,
  stiffness: 520,
  damping: 40,
  mass: 0.72,
};

const WAVE_SPRING = {
  type: "spring" as const,
  stiffness: 380,
  damping: 32,
  mass: 0.55,
};

const PILL_BUTTON =
  "ui-button ui-focus-target flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-40";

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
    const width = Math.max(1, Math.ceil(Math.max(rect.width, reserved?.width ?? 0)));
    const height = Math.max(1, Math.ceil(Math.max(rect.height, reserved?.height ?? 0)));
    const key = `${width}x${height}`;
    if (key === lastKey.current) return;
    lastKey.current = key;
    void window.collabute.ui.setRecordingPillBounds({ width, height });
  }, []);

  useLayoutEffect(() => {
    report();
  }, [lock, report]);

  return useCallback((element: HTMLDivElement | null) => {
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
  }, [report]);
}

function useMeasuredAxis(axis: "x" | "y"): {
  ref: (element: HTMLDivElement | null) => void;
  size: number;
} {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState(0);

  useLayoutEffect(() => {
    if (!node) return;
    const measure = () => {
      const next = axis === "y" ? node.scrollHeight : node.scrollWidth;
      setSize((current) => (current === next ? current : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [axis, node]);

  return { ref: setNode, size };
}

function clampUnit(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/** Neighbor blend so real levels read as a wave, not a barcode. */
function smoothWave(samples: number[]): number[] {
  return samples.map((sample, index) => {
    const prev = samples[index - 1] ?? sample;
    const next = samples[index + 1] ?? sample;
    return (prev + sample * 2.4 + next) / 4.4;
  });
}

function waveLength(sample: number, live: boolean): number {
  if (!live) return WAVE_MIN;
  return WAVE_MIN + Math.sqrt(clampUnit(sample)) * (WAVE_MAX - WAVE_MIN);
}

/** Each bar is a real recent audio sample. Oldest on the left / top. Silence is dots. */
function useVoiceSamples(live: boolean): number[] {
  const [samples, setSamples] = useState<number[]>(() =>
    Array.from({ length: WAVE_BARS }, () => 0)
  );

  useEffect(() => {
    if (!live) {
      setSamples(Array.from({ length: WAVE_BARS }, () => 0));
      return;
    }

    const unsub = window.collabute.recording.onAudioLevel((level) => {
      const next = clampUnit(level);
      setSamples((prev) => [...prev.slice(1), next]);
    });

    return unsub;
  }, [live]);

  return smoothWave(samples);
}

function VoiceWave({
  live,
  vertical,
  reduceMotion,
}: {
  live: boolean;
  vertical: boolean;
  reduceMotion: boolean;
}) {
  const samples = useVoiceSamples(live);
  const [bloom, setBloom] = useState(false);
  const spring = reduceMotion ? { duration: 0 } : WAVE_SPRING;

  useEffect(() => {
    if (!live || reduceMotion) {
      setBloom(false);
      return;
    }
    setBloom(true);
    const timer = window.setTimeout(() => setBloom(false), 280);
    return () => window.clearTimeout(timer);
  }, [live, reduceMotion]);

  return (
    <motion.span
      className="relative flex items-center justify-center overflow-hidden"
      initial={false}
      animate={
        live
          ? vertical
            ? { width: WAVE_MAX, height: WAVE_SPAN }
            : { width: WAVE_SPAN, height: WAVE_MAX }
          : vertical
            ? { width: 2, height: 36 }
            : { width: 36, height: 2 }
      }
      transition={reduceMotion ? { duration: 0 } : PILL_SPRING}
      aria-hidden="true"
    >
      <motion.span
        className="absolute rounded-full bg-white"
        initial={false}
        animate={{
          opacity: live ? 0 : 1,
          width: vertical ? 2 : 36,
          height: vertical ? 36 : 2,
        }}
        transition={reduceMotion ? { duration: 0 } : PILL_SPRING}
      />
      <motion.span
        className={cn(
          "absolute inset-0 flex items-center justify-center",
          vertical ? "flex-col" : "flex-row"
        )}
        initial={false}
        animate={{ opacity: live ? 1 : 0, gap: live ? WAVE_GAP : 0 }}
        transition={spring}
      >
        {samples.map((sample, index) => {
          const length = waveLength(sample, live);
          const center = (WAVE_BARS - 1) / 2;
          return (
            <motion.span
              key={index}
              className="block shrink-0 rounded-full bg-white"
              initial={false}
              animate={
                vertical
                  ? { width: length, height: WAVE_BAR }
                  : { height: length, width: WAVE_BAR }
              }
              transition={
                reduceMotion
                  ? { duration: 0 }
                  : {
                      ...WAVE_SPRING,
                      delay: bloom ? Math.abs(index - center) * 0.02 : 0,
                    }
              }
            />
          );
        })}
      </motion.span>
    </motion.span>
  );
}

function PillControl({
  index,
  open,
  reduceMotion,
  vertical,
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
  vertical: boolean;
  children: ReactNode;
  className?: string;
  title: string;
  ariaLabel?: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <motion.button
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
        x: vertical ? 0 : open ? 0 : -6,
        y: vertical ? (open ? 0 : -6) : 0,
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
  const [localFeedback, setLocalFeedback] = useState<
    LiveCueViewState["feedback"]
  >(null);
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
  const showWave = hovered && !isPaused;
  const reduceMotion = prefersReducedMotion();
  const surfaceRef = useReportedSurfaceSize(
    room ? (vertical ? PILL_ROOM.vertical : PILL_ROOM.horizontal) : null
  );
  const controls = useMeasuredAxis(vertical ? "y" : "x");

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
    const unsubCues = window.collabute.liveCues.onChanged((state) => {
      setCueState(state);
      setLocalFeedback(null);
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
      roomTimer.current = window.setTimeout(() => {
        roomTimer.current = null;
        setRoom(false);
      }, reduceMotion ? 0 : PILL_COLLAPSE_MS);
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

  if (!isVisible) {
    return null;
  }

  const feedback = localFeedback ?? cueState.feedback;
  const showCatchUp = cueState.canRequestCatchUp && !cue;

  return (
    <div
      className={cn(
        "flex h-full w-full overflow-visible",
        shellAlign(edge)
      )}
    >
      <div
        ref={surfaceRef}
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
        <motion.div
          className={cn(
            "flex items-center overflow-hidden rounded-full bg-[#111] text-white",
            vertical ? "flex-col" : "flex-row"
          )}
          initial={false}
          animate={
            vertical
              ? {
                  paddingLeft: hovered ? 8 : 6,
                  paddingRight: hovered ? 8 : 6,
                  paddingTop: hovered ? 12 : 10,
                  paddingBottom: hovered ? 12 : 10,
                }
              : {
                  paddingLeft: hovered ? 12 : 10,
                  paddingRight: hovered ? 12 : 10,
                  paddingTop: hovered ? 8 : 6,
                  paddingBottom: hovered ? 8 : 6,
                }
          }
          transition={reduceMotion ? { duration: 0 } : PILL_SPRING}
          onPointerDown={onCapsulePointerDown}
          onPointerMove={onCapsulePointerMove}
          onPointerUp={onCapsulePointerUp}
          onPointerCancel={onCapsulePointerUp}
        >
          <VoiceWave
            live={showWave}
            vertical={vertical}
            reduceMotion={reduceMotion}
          />

          <motion.div
            className="overflow-hidden"
            initial={false}
            animate={
              vertical
                ? { height: hovered ? controls.size : 0 }
                : { width: hovered ? controls.size : 0 }
            }
            transition={reduceMotion ? { duration: 0 } : PILL_SPRING}
          >
            <div
              ref={controls.ref}
              className={cn(
                "flex w-max items-center",
                vertical ? "flex-col pt-1.5" : "flex-row pl-1.5",
                hovered ? "pointer-events-auto" : "pointer-events-none"
              )}
              onPointerDown={(event) => event.stopPropagation()}
            >
              {showCatchUp ? (
                <PillControl
                  index={0}
                  open={hovered}
                  reduceMotion={reduceMotion}
                  vertical={vertical}
                  title="What you missed"
                  ariaLabel="What you missed"
                  onClick={() => {
                    void handleCatchUp();
                  }}
                >
                  <HugeiconsIcon icon={BubbleChatQuestionIcon} className="h-3 w-3" />
                </PillControl>
              ) : null}
              <PillControl
                index={showCatchUp ? 1 : 0}
                open={hovered}
                reduceMotion={reduceMotion}
                vertical={vertical}
                title={isPaused ? "Resume recording" : "Pause recording"}
                onClick={handlePauseResume}
                disabled={chromeBusy || recording?.status === "starting"}
              >
                {isPaused ? (
                  <HugeiconsIcon icon={PlayIcon} className="h-3 w-3" weight="fill" />
                ) : (
                  <HugeiconsIcon icon={PauseIcon} className="h-3 w-3" weight="fill" />
                )}
              </PillControl>
              <PillControl
                index={showCatchUp ? 2 : 1}
                open={hovered}
                reduceMotion={reduceMotion}
                vertical={vertical}
                className="text-red-400 hover:text-red-300"
                title="Stop recording"
                onClick={handleStop}
                disabled={chromeBusy}
              >
                <HugeiconsIcon icon={StopIcon} className="h-3 w-3" weight="fill" />
              </PillControl>
              <PillControl
                index={showCatchUp ? 3 : 2}
                open={hovered}
                reduceMotion={reduceMotion}
                vertical={vertical}
                title="Hide pill for this recording"
                ariaLabel="Hide pill for this recording"
                onClick={handleDismissPill}
              >
                <HugeiconsIcon icon={Cancel01Icon} className="h-2.5 w-2.5" weight="bold" />
              </PillControl>
            </div>
          </motion.div>
        </motion.div>

        <AnimatePresence>
          {cue ? (
            <motion.div
              key={cue.id}
              className="max-w-[280px] whitespace-normal rounded-[22px] bg-[#111] px-4 py-2.5 text-white"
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
              animate={{ opacity: 1, filter: "blur(0px)", scale: 1, x: 0, y: 0 }}
              exit={
                reduceMotion
                  ? undefined
                  : { opacity: 0, filter: "blur(4px)", scale: 0.97 }
              }
              transition={reduceMotion ? { duration: 0 } : PILL_SPRING}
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
  const kindDisplay = cue.action
    ? KIND_DISPLAY[cue.action.proposal.kind]
    : null;
  const tone = cue.action ? INTENT_TONE[cue.action.intent] : null;
  const lines = (cue.lines ?? []).filter(Boolean);
  const extra = [quote, ...lines, cue.footnote].filter(Boolean);

  return (
    <div className="flex flex-col items-center gap-1.5 text-center">
      <p className="line-clamp-2 text-[13px] font-medium leading-snug text-white">
        {cue.title}
      </p>
      {extra.length > 0 ? (
        <p className="line-clamp-2 text-[11px] leading-snug text-white/55">
          {extra[0]}
        </p>
      ) : null}
      {feedback ? (
        <p
          className={cn(
            "text-[10px]",
            feedback.tone === "error" ? "text-red-400" : "text-emerald-400"
          )}
        >
          {feedback.message}
        </p>
      ) : null}
      {showActions ? (
        <div className="flex items-center justify-center gap-1.5 pt-0.5">
          {showVerb ? (
            <button
              type="button"
              className={cn(
                "ui-button ui-focus-target inline-flex h-6 items-center rounded-full border px-2.5 text-[11px] font-semibold text-white disabled:opacity-70",
                tone
                  ? "border-white/20 bg-white/10 hover:bg-white/15"
                  : "border-white/20 bg-white/10 hover:bg-white/15",
                kindDisplay?.buttonClass
              )}
              onClick={onDispatch}
              disabled={isSubmitting}
            >
              {isSubmitting ? "Working…" : cue.verb}
            </button>
          ) : null}
          <button
            type="button"
            className="ui-button ui-focus-target inline-flex h-6 items-center rounded-full border border-white/15 bg-transparent px-2.5 text-[11px] font-medium text-white/80 hover:bg-white/10"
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
