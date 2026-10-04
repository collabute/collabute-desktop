import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Cancel01Icon, StopIcon } from "@hugeicons/core-free-icons";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useComposerVoice } from "@renderer/features/chat/hooks/use-composer-voice";
import type { DictationOverlayCommand } from "@shared/types";

const SPRING = {
  type: "spring" as const,
  stiffness: 520,
  damping: 40,
  mass: 0.72,
};

const NOTICE_HOLD_MS = 1_400;
const EASE = [0.22, 1, 0.36, 1] as const;
const SAVED_SCALE = [1, 1.02, 1];

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Floating dictation bar. Same dark card language as the meeting overlay,
 * with the live transcript and finish / discard controls of its own.
 */
export function DictationOverlay() {
  const voice = useComposerVoice();
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const finishingRef = useRef(false);
  const sessionRef = useRef(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [routing, setRouting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [finishHint, setFinishHint] = useState("Tap ⌘ once to finish");
  const reduceMotion = prefersReducedMotion();
  const leaveTimerRef = useRef(0);
  const leavingRef = useRef(false);
  const closedRef = useRef(false);
  const holdThenLeaveRef = useRef<() => void>(() => {});

  holdThenLeaveRef.current = () => {
    window.clearTimeout(leaveTimerRef.current);
    leaveTimerRef.current = window.setTimeout(() => {
      leavingRef.current = true;
      setLeaving(true);
    }, reduceMotion ? 900 : NOTICE_HOLD_MS);
  };

  function resetPresence(): void {
    window.clearTimeout(leaveTimerRef.current);
    leavingRef.current = false;
    closedRef.current = false;
    setLeaving(false);
    setNotice(null);
    setRouting(false);
  }

  async function finish(): Promise<void> {
    if (finishingRef.current) return;
    finishingRef.current = true;
    const current = voiceRef.current;
    const text = current.isListening ? await current.stop() : current.transcript;
    if (!text.trim()) {
      sessionRef.current += 1;
      current.cancel();
      finishingRef.current = false;
      await window.collabute.dictation.discard();
      return;
    }
    setRouting(true);
    const result = await window.collabute.dictation.commit(text);
    finishingRef.current = false;
    setRouting(false);
    if (result.action === "memory") {
      setNotice("Saved to memory");
      holdThenLeaveRef.current();
    }
  }

  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";

    const handle = (command: DictationOverlayCommand) => {
      if (command.type === "start") {
        finishingRef.current = false;
        resetPresence();
        setFinishHint(command.finishHint);
        const session = sessionRef.current + 1;
        sessionRef.current = session;
        void voiceRef.current.start().then((started) => {
          if (sessionRef.current === session && started) return;
          voiceRef.current.cancel();
        });
        return;
      }
      if (command.type === "stop") {
        void finish();
        return;
      }
      if (command.type === "cancel") {
        sessionRef.current += 1;
        voiceRef.current.cancel();
        void window.collabute.dictation.discard();
        return;
      }
      sessionRef.current += 1;
      voiceRef.current.cancel();
      setNotice(command.message);
      holdThenLeaveRef.current();
    };

    const unsubscribe = window.collabute.dictation.onCommand(handle);
    void window.collabute.dictation.ready();

    return () => {
      window.clearTimeout(leaveTimerRef.current);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!voice.error) return;
    void window.collabute.dictation.failed(voice.error);
    holdThenLeaveRef.current();
  }, [voice.error]);

  const message = notice ?? voice.error;
  const checking = !message && (routing || voice.isFinalizing);
  const caption = message ? "Dictation" : checking ? "Checking" : "Listening";
  const body =
    message ??
    (voice.transcript || (checking ? "Finishing…" : "Start speaking"));
  const crossfade = reduceMotion
    ? { duration: 0 }
    : { duration: 0.34, ease: EASE };

  return (
    <div className="flex h-full w-full items-end justify-center px-4 pb-3">
      <motion.div
        className="flex w-full max-w-[420px] flex-col items-center gap-2"
        initial={reduceMotion ? false : { opacity: 0, y: 8, filter: "blur(6px)", scale: 0.98 }}
        animate={
          leaving
            ? { opacity: 0, y: 14, filter: "blur(8px)", scale: 0.97 }
            : {
                opacity: 1,
                y: 0,
                filter: "blur(0px)",
                scale: message ? SAVED_SCALE : 1,
              }
        }
        transition={
          reduceMotion
            ? { duration: 0 }
            : leaving
              ? { duration: 0.42, ease: EASE }
              : message
                ? { duration: 0.55, ease: EASE }
                : SPRING
        }
        onAnimationComplete={() => {
          if (!leavingRef.current || closedRef.current) return;
          closedRef.current = true;
          void window.collabute.dictation.discard();
        }}
      >
        <div
          className="w-full overflow-hidden rounded-[22px] bg-[#111] px-4 py-3 text-center text-white shadow-[0_10px_28px_rgba(0,0,0,0.35)]"
          role="status"
          aria-live="polite"
        >
          <AnimatePresence mode="wait" initial={false}>
            {message ? (
              <motion.div
                key="notice"
                initial={reduceMotion ? false : { opacity: 0, y: 8, filter: "blur(6px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8, filter: "blur(6px)" }}
                transition={crossfade}
              >
                <p className="text-[11px] font-medium text-white/50">{caption}</p>
                {body === "Saved to memory" ? (
                  <p className="mt-1 flex items-center justify-center gap-2 text-[13px] font-medium leading-snug">
                    <SavedCheck />
                    {body}
                  </p>
                ) : (
                  <p className="mt-1 line-clamp-3 text-[13px] font-medium leading-snug">
                    {body}
                  </p>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="live"
                initial={reduceMotion ? false : { opacity: 0, y: 8, filter: "blur(6px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8, filter: "blur(6px)" }}
                transition={crossfade}
              >
                <p className="text-[11px] font-medium text-white/50">{caption}</p>
                <p className="mt-1 line-clamp-3 text-[13px] font-medium leading-snug">
                  {body}
                </p>
                <p className="mt-1 text-[11px] text-white/45">{finishHint}</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <AnimatePresence initial={false}>
          {message ? null : (
            <motion.div
              key="controls"
              className="flex items-center gap-2 rounded-full bg-[#111] px-3 py-2 text-white shadow-[0_10px_28px_rgba(0,0,0,0.35)]"
              initial={false}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8, filter: "blur(6px)" }}
              transition={crossfade}
            >
            <Waveform levels={voice.levels} active={voice.isListening} />
            <button
              type="button"
              className="ui-button ui-focus-target flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#111] disabled:opacity-40"
              title="Finish"
              aria-label="Finish dictation"
              disabled={voice.isFinalizing || routing}
              onClick={() => {
                void finish();
              }}
            >
              <HugeiconsIcon icon={StopIcon} className="h-3 w-3" />
            </button>
            <button
              type="button"
              className="ui-button ui-focus-target flex h-6 w-6 items-center justify-center rounded-full text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-40"
              title="Discard"
              aria-label="Discard dictation"
              disabled={voice.isFinalizing || routing}
              onClick={() => {
                voice.cancel();
                void window.collabute.dictation.discard();
              }}
            >
              <HugeiconsIcon icon={Cancel01Icon} className="h-3 w-3" />
            </button>
          </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

function SavedCheck() {
  return (
    <span
      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#34C759] text-white"
      aria-hidden="true"
    >
      <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none">
        <path
          d="M3.5 8.3 6.4 11.2 12.5 4.9"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

function Waveform({
  levels,
  active,
}: {
  levels: number[];
  active: boolean;
}) {
  const bars = 14;
  const step = Math.max(1, Math.floor(levels.length / bars));
  const samples = Array.from({ length: bars }, (_, index) => {
    return levels[Math.min(levels.length - 1, index * step)] ?? 0.16;
  });

  return (
    <div className="flex h-4 w-14 items-center justify-center gap-[3px]" aria-hidden="true">
      {samples.map((level, index) => (
        <span
          key={index}
          className={active ? "w-[2px] rounded-full bg-white" : "w-[2px] rounded-full bg-white/35"}
          style={{ height: `${Math.round(4 + level * 12)}px` }}
        />
      ))}
    </div>
  );
}
