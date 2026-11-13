import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AiVoiceIcon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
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
import type { PersonalBillingEntitlement } from "@shared/types";
import { comparePersonalTiers } from "@shared/lib/billing";
import { usePersonalBillingActions } from "@renderer/features/paywall/hooks/use-personal-billing-actions";
import { getPersonalPlanAction } from "@renderer/features/paywall/lib/personal-plans";
import { firstAsksForRole } from "../lib/first-asks";
import { EASE_OUT, ENTER, STAGGER, TEXT_SWAP } from "../lib/motion";
import { DrawnCheck } from "./drawn-check";
import {
  OnboardingHeadline,
  OnboardingShell,
  SceneNote,
} from "./onboarding-shell";
import { ObveePreview } from "./product-previews";

/**
 * Setup step: one spoken request to Obvee, the voice assistant, so people
 * meet it before Home. Done once Obvee starts working on something they said
 * (or they skip). Comes after the profile, so the suggestions fit their role.
 */
export function ObveeSetupStep({
  role,
  voice,
  onDone,
}: {
  role?: string | null;
  voice: FlowVoiceState;
  /** `asked`: Obvee took a request; false when skipped. */
  onDone: (asked: boolean) => void;
}) {
  const [dictation, setDictation] = useState<DictationShortcut>(
    DEFAULT_DICTATION_SHORTCUT,
  );
  const [agent, setAgent] = useState<DictationShortcut>(DEFAULT_AGENT_SHORTCUT);
  const [notice, setNotice] = useState<string | null>(null);
  const reduceMotion = useReducedMotion();
  const asked = voice.kind === "working" || voice.kind === "speaking";
  const [tried, setTried] = useState(false);
  const listening = voice.kind === "listening";
  const access = useObveeAccess();
  const locked = access.unlock !== null && !tried;
  const billing = usePersonalBillingActions();

  useEffect(() => {
    trackEvent(ONBOARDING_EVENTS.VIEWED_STEP, { step: "obvee" });
    let active = true;
    void window.collabute.dictation
      .getShortcut()
      .then((next) => {
        if (active) setDictation(next);
      })
      .catch(() => {});
    void window.collabute.dictation
      .getAgentShortcut()
      .then((next) => {
        if (active) setAgent(next);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Once Obvee has taken a request it stays done, even after it goes quiet.
  useEffect(() => {
    if (asked && !tried) {
      setTried(true);
      trackEvent(ONBOARDING_EVENTS.COMPLETED_STEP, { step: "obvee" });
    }
  }, [asked, tried]);

  const agentOn = !dictationShortcutsMatch(dictation, agent);
  const keys = dictationShortcutParts(agent);
  const shownKeys = agent.kind === "modifier" ? [...keys, ...keys] : keys;
  const label = keys.join(" ");

  const talk = async () => {
    setNotice(null);
    const result = await window.collabute.voice.startFlow();
    if (result.success) return;
    setNotice(
      result.reason === "meeting"
        ? t("Obvee pauses while a meeting is recording.")
        : result.reason === "busy"
          ? t("Finish dictating first.")
          : t("Obvee isn’t available on this computer yet."),
    );
  };

  const getPro = async () => {
    setNotice(null);
    if (!access.unlock || billing.isBusy) return;
    trackEvent(ONBOARDING_EVENTS.CLICKED_UPGRADE, {
      step: "obvee",
      action: access.unlock,
    });
    if (access.unlock === "change") await billing.openPortal("pro");
    else await billing.checkout("pro", { trial: access.unlock === "trial" });
  };

  const skip = () => {
    trackEvent(ONBOARDING_EVENTS.SKIPPED_STEP, { step: "obvee" });
    if (listening || asked) void window.collabute.voice.stopFlow();
    onDone(false);
  };

  return (
    <div>
      <OnboardingHeadline
        arrive={false}
        title={tried ? t("Obvee is on it.") : t("Now meet Obvee.")}
        turn={
          tried
            ? t("That’s all it takes.")
            : locked
              ? t("Obvee comes with Pro.")
              : !agentOn
                ? t("Click Talk to Obvee.")
                : agent.kind === "modifier"
                  ? t("Double-tap {keys} and ask.", { keys: label })
                  : t("Press {keys} and ask.", { keys: label })
        }
        lede={
          tried
            ? t(
                "Ask the same way from any app. Longer jobs keep running on Home while you work.",
              )
            : locked
              ? access.unlock === "trial"
                ? t(
                    "Flow types what you say, free. Obvee does what you ask, then answers out loud. Try Pro to meet it now.",
                  )
                : t(
                    "Flow types what you say, free. Obvee does what you ask, then answers out loud. Upgrade to Pro to meet it.",
                  )
              : t(
                  "Flow types what you say. Obvee does what you ask, then answers out loud. It works from any app.",
                )
        }
      />

      {!tried && agentOn && !locked ? (
        <div dir="ltr" className="mt-7 flex gap-2" aria-hidden>
          {shownKeys.map((key, index) => (
            <motion.kbd
              key={`${key}-${index}`}
              className={cn(
                "grid h-11 min-w-11 place-items-center rounded-[12px] border bg-foreground/[0.04] px-2.5 font-mono text-[18px] shadow-[inset_0_-2px_0_color-mix(in_srgb,var(--foreground)_8%,transparent)]",
                listening
                  ? "border-lavender/60 text-lavender"
                  : "border-border text-foreground",
              )}
              // A slow double press, over and over, until they try it.
              animate={
                reduceMotion || listening || shownKeys.length !== 2
                  ? { y: 0 }
                  : { y: [0, 2, 0, 0] }
              }
              transition={{
                duration: 1.2,
                times: [0, 0.12, 0.25, 1],
                repeat: Infinity,
                repeatDelay: 0.6,
                delay: index * 0.3,
              }}
            >
              {key}
            </motion.kbd>
          ))}
        </div>
      ) : null}

      {!tried ? (
        <div className="mt-7">
          <p className="text-[12.5px] font-medium text-muted-foreground">
            {t("Try one")}
          </p>
          <ul className="mt-2.5 flex flex-wrap gap-2">
            {firstAsksForRole(role).map((ask, index) => (
              <motion.li
                key={ask}
                dir="auto"
                initial={ENTER.initial}
                animate={ENTER.animate}
                transition={{
                  ...ENTER.transition,
                  delay: 0.2 + index * STAGGER,
                }}
                className="rounded-full border border-border bg-muted/50 px-3.5 py-2 font-display text-[14.5px] leading-snug tracking-[-0.01em]"
              >
                {t("“{ask}”", { ask: t(ask) })}
              </motion.li>
            ))}
          </ul>
        </div>
      ) : null}

      <div aria-live="polite" className="mt-3 min-h-5 text-[12.5px] leading-5">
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
          ) : tried ? (
            <motion.span
              key="done"
              {...TEXT_SWAP}
              className="flex items-center gap-1.5 text-muted-foreground"
            >
              <DrawnCheck className="size-3.5 text-success" />
              {t("It answers at the top of your screen.")}
            </motion.span>
          ) : (notice ?? billing.feedback?.message) ? (
            <motion.span
              key="notice"
              {...TEXT_SWAP}
              className="block text-destructive"
            >
              {notice ?? billing.feedback?.message}
            </motion.span>
          ) : null}
        </AnimatePresence>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        {tried ? (
          <Button
            type="button"
            className="rounded-full px-5 transition-transform duration-150 ease-out active:scale-[0.96]"
            onClick={() => onDone(true)}
          >
            {t("Continue")}
          </Button>
        ) : (
          <>
            {locked ? (
              <Button
                type="button"
                className="rounded-full px-5 transition-transform duration-150 ease-out active:scale-[0.96]"
                onClick={() => void getPro()}
                disabled={billing.isBusy}
              >
                {access.unlock === "trial"
                  ? t("Start Pro trial")
                  : access.unlock === "change"
                    ? t("Upgrade to Pro")
                    : t("Get Pro")}
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                className="gap-1.5 rounded-full transition-transform duration-150 ease-out active:scale-[0.96]"
                onClick={() => void talk()}
                disabled={listening || access.loading}
              >
                <HugeiconsIcon icon={AiVoiceIcon} className="h-3.5 w-3.5" />
                {t("Talk to Obvee")}
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              className="rounded-full text-muted-foreground"
              onClick={skip}
            >
              {t("Skip for now")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

/** The scene for the Obvee step: its card at the top, as it really shows. */
export function ObveeSetupAside({ voice }: { voice: FlowVoiceState }) {
  const line =
    voice.kind === "listening"
      ? voice.text || t("Listening…")
      : voice.kind === "working"
        ? voice.text || t("Working on it…")
        : voice.kind === "speaking" && voice.text
          ? voice.text
          : t("“You’ve got three meetings today. The next one is at 2.”");
  return (
    <>
      <div className="-mt-8 flex justify-center">
        <motion.div
          initial={{ y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.2, ease: EASE_OUT }}
        >
          <ObveePreview
            line={line}
            listening={
              voice.kind === "listening" ||
              voice.kind === "speaking" ||
              voice.kind === "idle"
            }
          />
        </motion.div>
      </div>
      <SceneNote eyebrow={t("Where it answers")} className="max-w-[360px]">
        <p className="font-display text-[22px] font-light italic leading-snug tracking-[-0.01em]">
          {t("“Obvee shows up at the top of your screen, in any app.”")}
        </p>
      </SceneNote>
    </>
  );
}

/**
 * Whether this user's plan includes Obvee. Only personal plans are gated
 * here; if the entitlement can't be read, the step behaves as before. Re-reads
 * after checkout so a started trial unlocks the step without a restart.
 */
function useObveeAccess(): {
  loading: boolean;
  unlock: "trial" | "subscribe" | "change" | null;
} {
  const [personal, setPersonal] = useState<
    PersonalBillingEntitlement | null | undefined
  >(undefined);
  useEffect(() => {
    let active = true;
    const read = () =>
      void window.collabute.billing
        .getEntitlement()
        .then((next) => {
          if (active) setPersonal(next.personal ?? null);
        })
        .catch(() => {
          if (active) setPersonal((prev) => prev ?? null);
        });
    read();
    const unsubscribe = window.collabute.billing.onSuccess(() => read());
    window.addEventListener("focus", read);
    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener("focus", read);
    };
  }, []);
  return { loading: personal === undefined, ...obveeAccessFrom(personal) };
}

/**
 * How a personal plan below Pro gets Obvee, or null when the step stays as it
 * is: Pro and up (out of minutes or past due is handled by Obvee's own gate),
 * old billing, or a plan we couldn't read. Matches the paywall's actions.
 */
export function obveeAccessFrom(
  personal: PersonalBillingEntitlement | null | undefined,
): { unlock: "trial" | "subscribe" | "change" | null } {
  if (!personal || comparePersonalTiers(personal.tier, "pro") >= 0) {
    return { unlock: null };
  }
  const action = getPersonalPlanAction(personal, "pro");
  return {
    unlock:
      action.kind === "trial" ||
      action.kind === "subscribe" ||
      action.kind === "change"
        ? action.kind
        : null,
  };
}

/** Obvee's state as the notch shows it (listening, working, speaking). */
function useFlowVoiceState(): FlowVoiceState {
  const [voice, setVoice] = useState<FlowVoiceState>({ kind: "idle" });
  useEffect(() => {
    const api = window.collabute.voice;
    if (!api) return;
    let active = true;
    const unsubscribe = api.onState((next) => {
      if (active) setVoice(next);
    });
    void api
      .getState()
      .then((next) => {
        if (active) setVoice(next);
      })
      .catch(() => {});
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  return voice;
}

/** The whole Obvee setup screen: the step on the left, its card on the scene. */
export function ObveeSetupScreen({
  role,
  onDone,
}: {
  role?: string | null;
  onDone: (asked: boolean) => void;
}) {
  const voice = useFlowVoiceState();
  return (
    <OnboardingShell step="obvee" aside={<ObveeSetupAside voice={voice} />}>
      <ObveeSetupStep role={role} voice={voice} onDone={onDone} />
    </OnboardingShell>
  );
}
