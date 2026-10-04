import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Cancel01Icon, StopIcon } from "@hugeicons/core-free-icons";
import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useComposerVoice } from "@renderer/features/chat/hooks/use-composer-voice";
import type { DictationOverlayCommand } from "@shared/types";

const SPRING = {
  type: "spring" as const,
  stiffness: 520,
  damping: 40,
  mass: 0.72,
};

const NOTICE_MS = 2_600;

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
  const reduceMotion = prefersReducedMotion();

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
      window.setTimeout(() => {
        void window.collabute.dictation.discard();
      }, NOTICE_MS);
    }
  }

  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";

    let hideTimer = 0;
    const scheduleHide = () => {
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => {
        void window.collabute.dictation.discard();
      }, NOTICE_MS);
    };

    const handle = (command: DictationOverlayCommand) => {
      window.clearTimeout(hideTimer);
      if (command.type === "start") {
        finishingRef.current = false;
        setRouting(false);
        setNotice(null);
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
      scheduleHide();
    };

    const unsubscribe = window.collabute.dictation.onCommand(handle);
    void window.collabute.dictation.ready();

    return () => {
      window.clearTimeout(hideTimer);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!voice.error) return;
    void window.collabute.dictation.failed(voice.error);
    const timer = window.setTimeout(() => {
      void window.collabute.dictation.discard();
    }, NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [voice.error]);

  const message = notice ?? voice.error;
  const caption = message
    ? "Dictation"
    : routing || voice.isFinalizing
      ? "Checking"
      : "Listening";
  const body =
    message ??
    (voice.transcript ||
      (voice.isFinalizing ? "Finishing…" : "Start speaking"));

  return (
    <div className="flex h-full w-full items-end justify-center px-4 pb-3">
      <motion.div
        className="flex w-full max-w-[420px] flex-col items-center gap-2"
        initial={reduceMotion ? false : { opacity: 0, y: 8, filter: "blur(6px)" }}
        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        transition={reduceMotion ? { duration: 0 } : SPRING}
      >
        <div
          className="w-full rounded-[22px] bg-[#111] px-4 py-3 text-center text-white shadow-[0_10px_28px_rgba(0,0,0,0.35)]"
          role="status"
          aria-live="polite"
        >
          <p className="text-[11px] font-medium text-white/50">{caption}</p>
          <p className="mt-1 line-clamp-3 text-[13px] font-medium leading-snug">
            {body}
          </p>
        </div>

        {message ? null : (
          <div className="flex items-center gap-2 rounded-full bg-[#111] px-3 py-2 text-white shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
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
          </div>
        )}
      </motion.div>
    </div>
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
