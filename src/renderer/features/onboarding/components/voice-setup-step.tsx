import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { KeyboardIcon, Mic01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@renderer/components/ui/button";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { t } from "@renderer/lib/i18n";
import { cn } from "@renderer/lib/utils";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { ONBOARDING_EVENTS } from "@renderer/lib/analytics/events";
import {
  DEFAULT_AGENT_SHORTCUT,
  DEFAULT_DICTATION_SHORTCUT,
  dictationShortcutLabel,
  type DictationShortcut,
} from "@shared/dictation-shortcut";
import {
  isWindowsMicBlocked,
  isWindowsPlatform,
  voiceKeyPlatform,
} from "@renderer/lib/platform";
import {
  systemDictationClash,
  type SystemDictationKey,
} from "@shared/system-dictation-key";
import type { PermissionState } from "@shared/types";
import type { FlowVoiceState } from "@shared/types/notch";
import {
  shortcutFailed,
  useVoiceShortcutHealth,
} from "@renderer/hooks/use-voice-shortcut-health";
import { OnboardingHeadline } from "./onboarding-shell";
import {
  PermissionRow,
  WindowsMicBlockedNotice,
} from "./permissions-setup-step";
import { DrawnCheck } from "./drawn-check";
import { EASE_OUT, REVEAL, TEXT_SWAP } from "../lib/motion";

/** How long the practice field waits for the key before offering a tip. */
const NO_KEY_HINT_MS = 8_000;

const LABEL_CLASS =
  "text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground";

/**
 * First setup step: the microphone, Accessibility (so the dictation key works
 * in every app), and one practice dictation into a field on this screen.
 * Windows has no Accessibility grant and never asks about the microphone, so
 * there the step only says so when Windows blocks the mic.
 */
export function VoiceSetupStep({
  onContinue,
}: {
  onContinue: (shortcut: DictationShortcut) => void;
}) {
  const [permissions, setPermissions] = useState<PermissionState | null>(null);
  const [requesting, setRequesting] = useState<
    "microphone" | "accessibility" | null
  >(null);
  const [shortcut, setShortcut] = useState<DictationShortcut>(
    DEFAULT_DICTATION_SHORTCUT
  );
  const [agentShortcut, setAgentShortcut] = useState<DictationShortcut>(
    DEFAULT_AGENT_SHORTCUT
  );
  const [systemKey, setSystemKey] = useState<SystemDictationKey>("unknown");
  const [voice, setVoice] = useState<FlowVoiceState>({ kind: "idle" });
  const [practiceText, setPracticeText] = useState("");
  const [heardOnce, setHeardOnce] = useState(false);
  const [practiceFocused, setPracticeFocused] = useState(false);
  const [showNoKeyHint, setShowNoKeyHint] = useState(false);
  const practiceRef = useRef<HTMLTextAreaElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    let active = true;
    const read = () => {
      void window.collabute.permissions.check().then((next) => {
        if (active) setPermissions(next);
      });
      void window.collabute.dictation.getSystemDictationKey().then((key) => {
        if (active) setSystemKey(key);
      });
    };
    read();
    void window.collabute.dictation.getShortcut().then((next) => {
      if (active) setShortcut(next);
    });
    void window.collabute.dictation
      .getAgentShortcut()
      .then((next) => {
        if (active) setAgentShortcut(next);
      })
      .catch(() => {});
    void window.collabute.voice
      .getState()
      .then((next) => {
        if (active) setVoice(next);
      })
      .catch(() => {});
    // Keep main's 2s permission poll running while this step is open.
    void window.collabute.permissions.startMonitoring();
    const unsubscribePermissions = window.collabute.permissions.onChanged(
      (next) => {
        if (active) setPermissions(next);
      }
    );
    const unsubscribeVoice = window.collabute.voice.onState((next) => {
      if (!active) return;
      setVoice(next);
      if (next.kind === "dictating") {
        setHeardOnce(true);
        setShowNoKeyHint(false);
      }
    });
    // macOS settings change outside the app; re-read when the user comes back.
    window.addEventListener("focus", read);
    return () => {
      active = false;
      unsubscribePermissions();
      void window.collabute.permissions.stopMonitoring();
      unsubscribeVoice();
      window.removeEventListener("focus", read);
    };
  }, []);

  const isWindows = isWindowsPlatform();
  const micBlocked = isWindows && isWindowsMicBlocked(permissions?.microphone);
  // Windows has no mic prompt: unless its privacy switch is off, the mic works.
  const micGranted = isWindows
    ? permissions !== null && !micBlocked
    : permissions?.microphone === "granted";
  const axGranted = isWindows || permissions?.accessibility === "granted";
  const ready = micGranted && axGranted;
  const listening = voice.kind === "dictating";
  const practiced = heardOnce && !listening && practiceText.trim().length > 0;

  useEffect(() => {
    if (!ready || !practiceFocused || heardOnce) return;
    const timer = window.setTimeout(
      () => setShowNoKeyHint(true),
      NO_KEY_HINT_MS
    );
    return () => window.clearTimeout(timer);
  }, [ready, practiceFocused, heardOnce]);

  const request = async (type: "microphone" | "accessibility") => {
    setRequesting(type);
    try {
      await window.collabute.permissions.request(type);
      setPermissions(await window.collabute.permissions.check());
    } finally {
      setRequesting(null);
    }
  };

  const handleContinue = () => {
    trackEvent(ONBOARDING_EVENTS.COMPLETED_STEP, {
      step: "voice",
      accessibility: axGranted,
      practiced,
    });
    onContinue(shortcut);
  };

  // Return continues, like a sheet's default button, except while typing in
  // the practice field or with a control focused.
  const continueRef = useRef(handleContinue);
  continueRef.current = handleContinue;
  useEffect(() => {
    if (!micGranted) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.isComposing) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("textarea, input, button, select, [role='combobox']"))
        return;
      event.preventDefault();
      continueRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [micGranted]);

  const keys = dictationShortcutLabel(shortcut, voiceKeyPlatform());
  const doubleTap = shortcut.kind === "modifier";
  // Windows: another app holds the key, so don't tell the user to press it.
  const shortcutBroken = shortcutFailed(useVoiceShortcutHealth(), "dictation");
  const brokenHint = t(
    "The dictation shortcut isn’t working. You can change it in Settings after setup."
  );
  const practicePrompt = shortcutBroken
    ? brokenHint
    : doubleTap
    ? t("Click here, double-tap {keys} and talk. Tap {keys} once to finish.", {
        keys,
      })
    : t("Click here, press {keys} and talk. Press {keys} again to finish.", {
        keys,
      });
  const clash = systemDictationClash(systemKey, shortcut, agentShortcut);
  const agentKeys = dictationShortcutParts(agentShortcut).join(" ");
  const continueHint = micBlocked
    ? t("Turn on the microphone in Windows Settings to continue")
    : !micGranted
      ? t("Allow the microphone to continue")
      : !axGranted
        ? t("The dictation key needs Accessibility")
        : practiced
          ? t("Next, tell it who you are")
          : t("Try it once, or continue");

  return (
    <div>
      <OnboardingHeadline
        title={t("Talk to Collabute.")}
        turn={
          shortcutBroken
            ? brokenHint
            : doubleTap
              ? t("Double-tap {keys} and talk.", { keys })
              : t("Say it with {keys}.", { keys })
        }
        lede={t(
          "Skip the typing and clicking. Your words land in whatever app you’re in, and Collabute does the work you ask for."
        )}
      />

      <div className="mt-9 divide-y divide-border overflow-hidden rounded-[14px] border border-border bg-card">
        <PermissionRow
          icon={<HugeiconsIcon icon={Mic01Icon} className="h-4 w-4" />}
          label={t("Microphone")}
          description={t("Listens only after you ask, until you tap again")}
          status={
            isWindows && micGranted
              ? "granted"
              : (permissions?.microphone ?? "unknown")
          }
          required
          onRequest={() => void request("microphone")}
          actionLabel={
            requesting === "microphone"
              ? t("Checking…")
              : isWindows
                ? t("Open settings")
                : t("Enable")
          }
          disabled={requesting !== null}
        />
        {isWindows ? null : (
          <PermissionRow
            icon={<HugeiconsIcon icon={KeyboardIcon} className="h-4 w-4" />}
            label={t("Accessibility")}
            description={t("Lets the key and your words work in any app")}
            status={permissions?.accessibility ?? "unknown"}
            required
            onRequest={() => void request("accessibility")}
            actionLabel={t("Enable")}
            disabled={requesting !== null}
            opensSystemPrefs
          />
        )}
      </div>

      {micBlocked ? (
        <div className="mt-4">
          <WindowsMicBlockedNotice
            onOpenSettings={() => void request("microphone")}
            disabled={requesting !== null}
          />
        </div>
      ) : null}

      <AnimatePresence initial={false}>
        {clash ? (
          <motion.div
            key="system-dictation"
            {...REVEAL}
            className="overflow-hidden"
          >
            <div className="mt-4 flex items-start justify-between gap-4 rounded-[12px] border border-border bg-muted/40 px-4 py-3">
              <div>
                <p className="text-[13px] font-medium text-foreground">
                  {t("macOS Dictation also starts on {keys}", {
                    keys:
                      clash === "dictation"
                        ? `${keys} ${keys}`
                        : `${agentKeys} ${agentKeys}`,
                  })}
                </p>
                <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                  {t(
                    "Both would start at once. In Keyboard settings, change the Dictation shortcut or turn Dictation off."
                  )}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0 rounded-full"
                onClick={() => {
                  void window.collabute.dictation.openKeyboardSettings();
                }}
              >
                {t("Open Keyboard settings")}
              </Button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {ready ? (
          <motion.div key="practice" {...REVEAL} className="overflow-hidden">
            <div className="space-y-2.5 pt-8">
              <label htmlFor="voice-practice" className={LABEL_CLASS}>
                {t("Try it")}
              </label>
              <div className="relative">
                <textarea
                  id="voice-practice"
                  ref={practiceRef}
                  value={practiceText}
                  onChange={(event) => setPracticeText(event.target.value)}
                  onFocus={() => setPracticeFocused(true)}
                  onBlur={() => setPracticeFocused(false)}
                  placeholder={practicePrompt}
                  rows={2}
                  dir="auto"
                  className="block w-full resize-none border-0 border-b border-border bg-transparent px-0 pb-2.5 pt-1.5 text-[16px] leading-6 text-foreground outline-none transition-colors duration-200 placeholder:text-muted-foreground/60 focus:border-foreground"
                />
                {/* The underline fills from the start of the line while it listens,
              and turns green once the words have landed. */}
                <motion.span
                  aria-hidden
                  className={cn(
                    "absolute inset-x-0 bottom-0 h-0.5 origin-left overflow-hidden rounded-full transition-colors duration-300 rtl:origin-right",
                    practiced ? "bg-success" : "bg-lavender"
                  )}
                  initial={false}
                  animate={{ scaleX: listening || practiced ? 1 : 0 }}
                  transition={{
                    duration: listening ? 0.5 : 0.3,
                    ease: EASE_OUT,
                  }}
                >
                  {listening && !reduceMotion ? (
                    <motion.span
                      className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/80 to-transparent"
                      initial={{ x: "-100%" }}
                      animate={{ x: "300%" }}
                      transition={{
                        duration: 1.3,
                        ease: "linear",
                        repeat: Infinity,
                      }}
                    />
                  ) : null}
                </motion.span>
              </div>
              {/* The caption updates many times a second; only the switch between
              states animates, never the words themselves. */}
              <div
                aria-live="polite"
                className="min-h-5 text-[12.5px] leading-5 text-muted-foreground"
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
                  ) : practiced ? (
                    <motion.span
                      key="practiced"
                      {...TEXT_SWAP}
                      className="flex items-center gap-1.5"
                    >
                      <DrawnCheck className="size-3.5 text-success" />
                      {t(
                        "That’s it. It works the same in Slack, Mail and your editor."
                      )}
                    </motion.span>
                  ) : showNoKeyHint && !shortcutBroken ? (
                    <motion.span key="no-key" {...TEXT_SWAP} className="block">
                      {doubleTap
                        ? t(
                            "Nothing yet? Tap {keys} twice, quickly, then talk.",
                            {
                              keys,
                            }
                          )
                        : t("Nothing yet? Check the key and try again.")}
                    </motion.span>
                  ) : null}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="mt-8 flex items-center gap-4">
        <button
          type="button"
          onClick={handleContinue}
          disabled={!micGranted}
          className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-[14px] font-medium text-primary-foreground transition-[opacity,scale] duration-150 ease-out hover:opacity-90 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100"
        >
          {t("Continue")}
        </button>
        <span className="relative text-[12.5px] text-muted-foreground">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={continueHint} {...TEXT_SWAP} className="block">
              {continueHint}
            </motion.span>
          </AnimatePresence>
        </span>
      </div>
    </div>
  );
}
