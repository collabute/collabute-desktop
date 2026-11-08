import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Button } from "@renderer/components/ui/button";
import { t } from "@renderer/lib/i18n";
import { ONBOARDING_EVENTS } from "@renderer/lib/analytics/events";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import {
  DEFAULT_AGENT_SHORTCUT,
  DEFAULT_DICTATION_SHORTCUT,
  dictationShortcutParts,
  type DictationShortcut,
} from "@shared/dictation-shortcut";
import { EASE_OUT, ENTER, LEAVE } from "../lib/motion";
import type { OnboardingScene } from "./onboarding-shell";
import { FlowPreview, MeetingPreview, ObveePreview } from "./product-previews";

/** Meetings, Flow, Obvee: what Collabute does, one per slide. */
export const WELCOME_SLIDE_COUNT = 3;

const SLIDE_SCENES: readonly OnboardingScene[] = [
  "permissions",
  "profile",
  "plan",
];

export function welcomeSlideScene(slide: number): OnboardingScene {
  return SLIDE_SCENES[slide] ?? "permissions";
}

/** The two shortcuts, as they're set (defaults until they load). */
function useShortcuts(): {
  dictation: DictationShortcut;
  agent: DictationShortcut;
} {
  const [dictation, setDictation] = useState(DEFAULT_DICTATION_SHORTCUT);
  const [agent, setAgent] = useState(DEFAULT_AGENT_SHORTCUT);
  useEffect(() => {
    let active = true;
    void window.collabute.dictation
      ?.getShortcut()
      .then((next) => {
        if (active) setDictation(next);
      })
      .catch(() => {});
    void window.collabute.dictation
      ?.getAgentShortcut()
      .then((next) => {
        if (active) setAgent(next);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return { dictation, agent };
}

function Keys({ shortcut }: { shortcut: DictationShortcut }) {
  const keys = dictationShortcutParts(shortcut);
  const shown = shortcut.kind === "modifier" ? [...keys, ...keys] : keys;
  return (
    <div dir="ltr" className="mt-5 flex gap-1.5" aria-hidden>
      {shown.map((key, index) => (
        <kbd
          key={`${key}-${index}`}
          className="grid h-8 min-w-8 place-items-center rounded-[9px] border border-border bg-foreground/[0.04] px-2 font-mono text-small text-foreground shadow-[inset_0_-1px_0_color-mix(in_srgb,var(--foreground)_8%,transparent)]"
        >
          {key}
        </kbd>
      ))}
    </div>
  );
}

function keysLabel(shortcut: DictationShortcut): string {
  return dictationShortcutParts(shortcut).join(" ");
}

/**
 * Setup's first screen: three short slides on what Collabute does (meeting
 * notes, Flow dictation, Obvee the voice assistant), so the steps after it
 * make sense. Skip intro goes straight to setup.
 */
export function WelcomeTourStep({
  slide,
  onSlide,
  onDone,
}: {
  slide: number;
  onSlide: (slide: number) => void;
  onDone: () => void;
}) {
  const { dictation, agent } = useShortcuts();
  const last = slide === WELCOME_SLIDE_COUNT - 1;

  useEffect(() => {
    trackEvent(ONBOARDING_EVENTS.VIEWED_STEP, {
      step: "welcome",
      slide: slide + 1,
    });
  }, [slide]);

  const next = () => {
    trackEvent(ONBOARDING_EVENTS.CLICKED_NEXT, {
      step: "welcome",
      slide: slide + 1,
    });
    if (last) {
      trackEvent(ONBOARDING_EVENTS.COMPLETED_STEP, { step: "welcome" });
      onDone();
      return;
    }
    onSlide(slide + 1);
  };

  const back = () => {
    trackEvent(ONBOARDING_EVENTS.CLICKED_BACK, {
      step: "welcome",
      slide: slide + 1,
    });
    onSlide(slide - 1);
  };

  const skip = () => {
    trackEvent(ONBOARDING_EVENTS.SKIPPED_STEP, {
      step: "welcome",
      slide: slide + 1,
    });
    onDone();
  };

  // Arrow keys move between slides, Enter goes on.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const rtl = document.documentElement.dir === "rtl";
      const forward = rtl ? "ArrowLeft" : "ArrowRight";
      const backward = rtl ? "ArrowRight" : "ArrowLeft";
      if (event.key === forward || event.key === "Enter") {
        event.preventDefault();
        next();
      } else if (event.key === backward && slide > 0) {
        event.preventDefault();
        back();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const slides: {
    eyebrow: string;
    title: string;
    turn: string;
    lede: string;
    keys?: ReactNode;
  }[] = [
    {
      eyebrow: t("Meetings"),
      title: t("Every meeting,"),
      turn: t("written down."),
      lede: t(
        "Collabute records and transcribes your calls, then writes the summary and the action items, so you can stay in the conversation."
      ),
    },
    {
      eyebrow: t("Flow · dictation"),
      title: t("Talk instead"),
      turn: t("of typing."),
      lede:
        dictation.kind === "modifier"
          ? t(
              "Double-tap {keys} in any app and say it. Flow cleans it up and types it where your cursor is: Slack, Mail, your editor.",
              { keys: keysLabel(dictation) }
            )
          : t(
              "Press {keys} in any app and say it. Flow cleans it up and types it where your cursor is: Slack, Mail, your editor.",
              { keys: keysLabel(dictation) }
            ),
      keys: <Keys shortcut={dictation} />,
    },
    {
      eyebrow: t("Obvee · voice assistant"),
      title: t("Ask, and it"),
      turn: t("gets done."),
      lede:
        agent.kind === "modifier"
          ? t(
              "Double-tap {keys} and ask out loud. Obvee drafts the email, files the ticket, checks your calendar, and tells you when it’s done.",
              { keys: keysLabel(agent) }
            )
          : t(
              "Press {keys} and ask out loud. Obvee drafts the email, files the ticket, checks your calendar, and tells you when it’s done.",
              { keys: keysLabel(agent) }
            ),
      keys: <Keys shortcut={agent} />,
    },
  ];
  const current = slides[slide] ?? slides[0];

  return (
    <div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={slide}
          initial={ENTER.initial}
          animate={ENTER.animate}
          exit={LEAVE}
          transition={ENTER.transition}
        >
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-lavender">
            {t("{index} of {count}", {
              index: slide + 1,
              count: WELCOME_SLIDE_COUNT,
            })}{" "}
            · {current.eyebrow}
          </p>
          <h1 className="mt-3 font-display text-[40px] leading-[1.03] tracking-[-0.03em] text-foreground">
            {current.title}
            <em className="block font-light italic">{current.turn}</em>
          </h1>
          <p className="mt-4 max-w-sm text-[14px] leading-6 text-muted-foreground">
            {current.lede}
          </p>
          {current.keys}
        </motion.div>
      </AnimatePresence>

      <div
        className="mt-8 flex gap-1.5"
        role="tablist"
        aria-label={t("Welcome slides")}
      >
        {slides.map((item, index) => (
          <button
            key={item.eyebrow}
            type="button"
            role="tab"
            aria-selected={index === slide}
            aria-label={item.eyebrow}
            onClick={() => onSlide(index)}
            className="grid h-4 place-items-center"
          >
            <motion.span
              className="block h-1.5 rounded-full"
              initial={false}
              animate={{
                width: index === slide ? 22 : 6,
                backgroundColor:
                  index === slide ? "var(--lavender)" : "var(--border)",
              }}
              transition={{ duration: 0.3, ease: EASE_OUT }}
            />
          </button>
        ))}
      </div>

      <div className="mt-7 flex items-center gap-2">
        <Button
          type="button"
          className="rounded-full px-5 transition-transform duration-150 ease-out active:scale-[0.96]"
          onClick={next}
        >
          {last ? t("Set it up") : t("Next")}
        </Button>
        {slide > 0 ? (
          <Button
            type="button"
            variant="ghost"
            className="rounded-full text-muted-foreground"
            onClick={back}
          >
            {t("Back")}
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            className="rounded-full text-muted-foreground"
            onClick={skip}
          >
            {t("Skip intro")}
          </Button>
        )}
      </div>
    </div>
  );
}

/** The scene's foreground for each slide: that part of Collabute at work. */
export function WelcomeTourAside({ slide }: { slide: number }) {
  if (slide === 2) {
    return (
      <div className="-mt-8 flex justify-center">
        <motion.div
          initial={{ y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.2, ease: EASE_OUT }}
        >
          <ObveePreview
            line={t(
              "“Drafted the reply to Sam and moved your 3pm. Want me to send it?”"
            )}
            actions
          />
        </motion.div>
      </div>
    );
  }
  return (
    <div className="flex flex-1 items-center justify-center">
      <motion.div
        initial={{ y: 16, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        transition={{ duration: 0.6, delay: 0.15, ease: EASE_OUT }}
      >
        {slide === 0 ? <MeetingPreview /> : <FlowPreview />}
      </motion.div>
    </div>
  );
}
