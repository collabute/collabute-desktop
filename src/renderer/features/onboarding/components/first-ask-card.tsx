import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AiVoiceIcon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { t } from "@renderer/lib/i18n";
import { voiceKeyPlatform } from "@renderer/lib/platform";
import {
  shortcutFailed,
  useVoiceShortcutHealth,
} from "@renderer/hooks/use-voice-shortcut-health";
import {
  flowBlockedByDictation,
  flowShortcutLabel,
} from "@shared/flow-shortcut";
import { ONBOARDING_EVENTS } from "@renderer/lib/analytics/events";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import {
  DEFAULT_AGENT_SHORTCUT,
  DEFAULT_DICTATION_SHORTCUT,
  dictationShortcutParts,
  dictationShortcutsMatch,
  type DictationShortcut,
} from "@shared/dictation-shortcut";
import type { FlowVoiceState } from "@shared/types/notch";
import { PRODUCT_ONBOARDING_TOUR_ID } from "../lib/product-onboarding-tour";
import { firstAsksForRole } from "../lib/first-asks";
import {
  EASE_IN,
  EASE_OUT,
  ENTER,
  STAGGER,
  SWAP,
  TEXT_SWAP,
} from "../lib/motion";
import { DrawnCheck } from "./drawn-check";

/** The confirmation stays up this long unless dismissed. */
const DONE_HOLD_MS = 8_000;
/** Home rises first; the card follows once the page has settled. */
const ARRIVE_DELAY_S = 0.8;

interface FirstAskCardProps {
  run: boolean;
  /** The role from onboarding, to pick suggestions. */
  role?: string | null;
  /** Flow took a spoken request. */
  onAsked: () => void;
  onSkip: () => void;
}

/**
 * The last setup step, on Home: one spoken request to Obvee. It finishes when
 * Obvee starts working on something the person said.
 */
export function FirstAskCard({ run, ...props }: FirstAskCardProps) {
  return (
    <AnimatePresence>
      {run ? <FirstAskPanel key="first-ask" {...props} /> : null}
    </AnimatePresence>
  );
}

/** Height that follows the content, so a state change grows or shrinks the
 *  card smoothly instead of snapping. */
function useMeasuredHeight() {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | "auto">("auto");
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setHeight(entry.borderBoxSize[0]?.blockSize ?? entry.contentRect.height)
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, height] as const;
}

function FirstAskPanel({
  role,
  onAsked,
  onSkip,
}: Omit<FirstAskCardProps, "run">) {
  const [voice, setVoice] = useState<FlowVoiceState>({ kind: "idle" });
  const [shortcut, setShortcut] = useState<DictationShortcut>(
    DEFAULT_DICTATION_SHORTCUT
  );
  const [agentShortcut, setAgentShortcut] = useState<DictationShortcut>(
    DEFAULT_AGENT_SHORTCUT
  );
  const [asked, setAsked] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [contentRef, height] = useMeasuredHeight();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    trackEvent(ONBOARDING_EVENTS.VIEWED_STEP, {
      flowId: PRODUCT_ONBOARDING_TOUR_ID,
      stepId: "first_ask",
    });
    let active = true;
    const unsubscribe = window.collabute.voice.onState((next) => {
      if (!active) return;
      setVoice(next);
      if (next.kind === "working" || next.kind === "speaking") setAsked(true);
    });
    void window.collabute.dictation
      .getShortcut()
      .then((next) => {
        if (active) setShortcut(next);
      })
      .catch(() => {});
    void window.collabute.dictation
      .getAgentShortcut()
      .then((next) => {
        if (active) setAgentShortcut(next);
      })
      .catch(() => {});
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!asked) return;
    const timer = window.setTimeout(onAsked, DONE_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [asked, onAsked]);

  // Obvee's shortcut is off while dictation has the same one. On Windows
  // Obvee is Ctrl+Alt+Space, and a shortcut that failed to register is off too.
  const windows = voiceKeyPlatform() === "windows";
  const health = useVoiceShortcutHealth();
  const agentOn = windows
    ? !flowBlockedByDictation(shortcut, "windows") &&
      !shortcutFailed(health, "flow")
    : !dictationShortcutsMatch(shortcut, agentShortcut);
  const agentKeys = windows
    ? flowShortcutLabel("windows")
    : dictationShortcutParts(agentShortcut).join(" ");
  const listening = voice.kind === "listening";

  const talk = async () => {
    setNotice(null);
    const result = await window.collabute.voice.startFlow();
    if (result.success) return;
    setNotice(
      result.reason === "meeting"
        ? t("Obvee pauses while a meeting is recording.")
        : result.reason === "busy"
          ? t("Finish dictating first.")
          : t("Obvee isn’t available on this computer yet.")
    );
  };

  return (
    <motion.div
      role="dialog"
      aria-label={t("First ask")}
      className="fixed bottom-6 end-6 z-40 w-[360px] origin-bottom-right rounded-[18px] border border-border bg-popover text-popover-foreground shadow-[var(--shadow-floating)] rtl:origin-bottom-left"
      initial={{ opacity: 0, y: 16, scale: 0.97, filter: "blur(6px)" }}
      animate={{
        opacity: 1,
        y: 0,
        scale: 1,
        filter: "blur(0px)",
        transitionEnd: { filter: "none" },
      }}
      exit={{
        opacity: 0,
        y: 8,
        scale: 0.98,
        filter: "blur(4px)",
        transition: { duration: 0.2, ease: EASE_IN },
      }}
      transition={{ duration: 0.5, delay: ARRIVE_DELAY_S, ease: EASE_OUT }}
    >
      {/* While Flow listens, the edge glows: the card answers the same
          moment the notch does. */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -inset-px rounded-[18px] border border-lavender/70 shadow-[0_0_28px_-6px_var(--lavender)]"
        initial={false}
        animate={
          listening
            ? reduceMotion
              ? { opacity: 1 }
              : { opacity: [0.45, 1, 0.45] }
            : { opacity: 0 }
        }
        transition={
          listening && !reduceMotion
            ? { duration: 1.6, ease: "easeInOut", repeat: Infinity }
            : { duration: 0.25, ease: EASE_OUT }
        }
      />
      <motion.div
        className="overflow-hidden"
        initial={false}
        animate={{ height }}
        transition={{ duration: 0.4, ease: EASE_OUT }}
      >
        <div ref={contentRef} className="p-5">
          <AnimatePresence mode="popLayout" initial={false}>
            {asked ? (
              <motion.div key="done" {...SWAP} className="origin-top-left">
                <p className="flex items-center gap-1.5 text-eyebrow text-success">
                  <DrawnCheck className="size-3.5" />
                  {t("First ask")}
                </p>
                <h2 className="mt-2 font-display text-[24px] leading-[1.1] tracking-[-0.02em]">
                  {t("Obvee is on it.")}
                  <em className="block font-light italic">
                    {t("Keep working.")}
                  </em>
                </h2>
                <p className="mt-3 text-small leading-5 text-muted-foreground">
                  {t(
                    "Its jobs show up on Home while they run. Ask again the same way any time."
                  )}
                </p>
                <div className="mt-4">
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-full transition-transform duration-150 ease-out active:scale-[0.96]"
                    onClick={onAsked}
                  >
                    {t("Got it")}
                  </Button>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="ask"
                exit={SWAP.exit}
                transition={SWAP.transition}
              >
                <p className="text-eyebrow text-lavender">{t("First ask")}</p>
                <h2 className="mt-2 font-display text-[24px] leading-[1.1] tracking-[-0.02em]">
                  {t("Now ask for something.")}
                  <em className="block font-light italic">
                    {!agentOn
                      ? t("Click Talk to Obvee.")
                      : windows || agentShortcut.kind === "combo"
                        ? t("Press {keys}.", { keys: agentKeys })
                        : t("Double-tap {keys}.", { keys: agentKeys })}
                  </em>
                </h2>
                <p className="mt-3 text-small leading-5 text-muted-foreground">
                  {t(
                    "Say it the way you’d ask a teammate. If it needs Linear or your calendar, Obvee asks to connect them."
                  )}
                </p>
                <ul className="mt-4 space-y-2">
                  {firstAsksForRole(role).map((ask, index) => (
                    <motion.li
                      key={ask}
                      dir="auto"
                      initial={ENTER.initial}
                      animate={ENTER.animate}
                      transition={{
                        ...ENTER.transition,
                        delay: ARRIVE_DELAY_S + 0.18 + index * STAGGER,
                      }}
                      className="rounded-[12px] bg-muted/60 px-3.5 py-2.5 font-display text-[15px] leading-snug tracking-[-0.01em]"
                    >
                      {t("“{ask}”", { ask: t(ask) })}
                    </motion.li>
                  ))}
                </ul>
                <div
                  aria-live="polite"
                  className="mt-3 min-h-5 text-xs leading-5"
                >
                  <AnimatePresence mode="popLayout" initial={false}>
                    {listening ? (
                      <motion.span
                        key="listening"
                        {...TEXT_SWAP}
                        className="block text-lavender"
                      >
                        {voice.text
                          ? t("Listening… {caption}", { caption: voice.text })
                          : t("Listening…")}
                      </motion.span>
                    ) : notice ? (
                      <motion.span
                        key="notice"
                        {...TEXT_SWAP}
                        className="block text-destructive"
                      >
                        {notice}
                      </motion.span>
                    ) : null}
                  </AnimatePresence>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="gap-1.5 rounded-full transition-transform duration-150 ease-out active:scale-[0.96]"
                    onClick={() => void talk()}
                    disabled={listening}
                  >
                    <HugeiconsIcon icon={AiVoiceIcon} className="h-3.5 w-3.5" />
                    {t("Talk to Obvee")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="rounded-full text-muted-foreground transition-transform duration-150 ease-out active:scale-[0.96]"
                    onClick={() => {
                      trackEvent(ONBOARDING_EVENTS.SKIPPED_STEP, {
                        flowId: PRODUCT_ONBOARDING_TOUR_ID,
                        stepId: "first_ask",
                      });
                      onSkip();
                    }}
                  >
                    {t("Skip")}
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </motion.div>
  );
}
