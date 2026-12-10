import { useState, useCallback } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { OnboardingForm, type OnboardingFormData } from "./onboarding-form";
import { MemoryPreviewCard } from "./memory-preview-card";
import { VoiceSetupStep } from "./voice-setup-step";
import {
  WelcomeTourAside,
  WelcomeTourStep,
  welcomeSlideScene,
} from "./welcome-tour-step";
import { REVEAL } from "../lib/motion";
import {
  heardAboutEventProperties,
  type HeardAboutAnswer,
} from "../lib/heard-about";
import {
  OnboardingHeadline,
  OnboardingShell,
  SceneNote,
} from "./onboarding-shell";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { ONBOARDING_EVENTS } from "@renderer/lib/analytics/events";
import type { OnboardingCompletionResult } from "@shared/lib/onboarding";
import { t } from "@renderer/lib/i18n";
import {
  isMacPlatform,
  isVoicePlatform,
  voiceKeyPlatform,
} from "@renderer/lib/platform";
import {
  dictationShortcutLabel,
  type DictationShortcut,
} from "@shared/dictation-shortcut";

interface OnboardingViewProps {
  userName?: string;
  organizationName?: string;
  isPersonalOnboarding?: boolean;
  onComplete: (
    result: OnboardingCompletionResult,
    data: { name: string; companyName: string; role: string }
  ) => void | Promise<void>;
}

export function OnboardingView({
  userName,
  organizationName,
  isPersonalOnboarding = false,
  onComplete,
}: OnboardingViewProps) {
  const [formData, setFormData] = useState({
    name: userName ?? "",
    companyName: organizationName ?? "",
    role: "",
    acceptedLegal: false,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Mac: what Collabute is, then voice. Windows: voice, so the profile
  // can be said. Everywhere else: the profile only.
  const [stage, setStage] = useState<"welcome" | "voice" | "profile">(() =>
    isMacPlatform() ? "welcome" : isVoicePlatform() ? "voice" : "profile"
  );
  const [welcomeSlide, setWelcomeSlide] = useState(0);
  const [shortcut, setShortcut] = useState<DictationShortcut | null>(null);
  const [leaving, setLeaving] = useState(false);
  const reduceMotion = useReducedMotion();

  const handleFieldChange = useCallback(
    (
      field: "name" | "companyName" | "role" | "acceptedLegal",
      value: string | boolean
    ) => {
      setFormData((prev) => ({ ...prev, [field]: value }));
    },
    []
  );

  const completeOnboardingFlow = useCallback(
    async (
      result: OnboardingCompletionResult,
      data: { name: string; companyName: string; role: string },
      heardAbout: HeardAboutAnswer | null
    ) => {
      try {
        trackEvent(ONBOARDING_EVENTS.COMPLETED_STEP, {
          step: "profile",
        });
        if (heardAbout) {
          trackEvent(
            ONBOARDING_EVENTS.HEARD_ABOUT,
            heardAboutEventProperties(heardAbout)
          );
        }
      } catch (trackingError) {
        console.warn("[Onboarding] Failed to track completion:", trackingError);
      }

      await Promise.resolve(onComplete(result, data));
    },
    [onComplete]
  );

  const handleSubmit = async ({ heardAbout, ...data }: OnboardingFormData) => {
    setIsSubmitting(true);
    setError(null);
    let shouldResetSubmitting = true;

    try {
      const result = isPersonalOnboarding
        ? await window.collabute.onboarding.completePersonal({
            name: data.name,
            role: data.role,
          })
        : await window.collabute.onboarding.complete(data);

      if (result.success) {
        shouldResetSubmitting = false;
        // Let setup settle back before Home rises in its place.
        setLeaving(true);
        if (!reduceMotion)
          await new Promise((resolve) => setTimeout(resolve, 320));
        await completeOnboardingFlow(result, data, heardAbout);
      } else {
        const errorMsg = result.error ?? t("Failed to complete onboarding");
        if (errorMsg.includes("network") || errorMsg.includes("fetch")) {
          setError(
            t(
              "Connection failed. Please check your internet connection and try again."
            )
          );
        } else if (
          errorMsg.includes("validation") ||
          errorMsg.includes("invalid")
        ) {
          setError(t("Please check your input and try again."));
        } else if (/^Error:\s*\d{3}$/.test(errorMsg)) {
          setError(t("Something went wrong. Please try again in a moment."));
        } else {
          setError(errorMsg);
        }
      }
    } catch (err) {
      const error = err instanceof Error ? err.message : t("An error occurred");
      if (error.includes("network") || error.includes("fetch")) {
        setError(
          t(
            "Connection failed. Please check your internet connection and try again."
          )
        );
      } else if (/^Error:\s*\d{3}$/.test(error)) {
        setError(t("Something went wrong. Please try again in a moment."));
      } else {
        setError(error);
      }
    } finally {
      if (shouldResetSubmitting) {
        setIsSubmitting(false);
      }
    }
  };

  const firstName = formData.name.trim().split(/\s+/)[0];
  const keys = shortcut
    ? dictationShortcutLabel(shortcut, voiceKeyPlatform())
    : "";
  const voiceLede = shortcut
    ? shortcut.kind === "modifier"
      ? t("Click a field, double-tap {keys} and say it. Typing works too.", {
          keys,
        })
      : t("Click a field and use {keys} to say it. Typing works too.", { keys })
    : null;

  if (stage === "welcome") {
    return (
      <OnboardingShell
        step="welcome"
        scene={welcomeSlideScene(welcomeSlide)}
        asideKey={String(welcomeSlide)}
        aside={<WelcomeTourAside slide={welcomeSlide} />}
      >
        <WelcomeTourStep
          slide={welcomeSlide}
          onSlide={setWelcomeSlide}
          onDone={() => setStage("voice")}
        />
      </OnboardingShell>
    );
  }

  if (stage === "voice") {
    return (
      <OnboardingShell
        step="voice"
        aside={
          <SceneNote
            eyebrow={t("How it listens")}
            className="mt-auto max-w-[360px]"
          >
            <p className="font-display text-[22px] font-light italic leading-snug tracking-[-0.01em]">
              {t("“It listens when you ask, and stops when you tap again.”")}
            </p>
            <p className="mt-2 text-small leading-5 text-white/75">
              {t(
                "System audio and meeting reminders wait until your first meeting."
              )}
            </p>
          </SceneNote>
        }
      >
        <VoiceSetupStep
          onContinue={(next) => {
            setShortcut(next);
            setStage("profile");
          }}
        />
      </OnboardingShell>
    );
  }

  return (
    <OnboardingShell
      step="profile"
      leaving={leaving}
      aside={
        <>
          {/* Drops onto the scene like a card set on a desk. */}
          <motion.div
            initial={{ opacity: 0, y: -14, rotate: -3, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
            transition={{
              type: "spring",
              stiffness: 260,
              damping: 24,
              delay: 0.25,
            }}
          >
            <MemoryPreviewCard
              name={formData.name}
              companyName={formData.companyName}
              role={formData.role}
              acceptedLegal={formData.acceptedLegal}
            />
          </motion.div>
          <SceneNote className="max-w-[340px]">
            <p className="font-display text-[22px] font-light italic leading-snug tracking-[-0.01em]">
              {t("“Say it once. It remembers who you are and how you work.”")}
            </p>
          </SceneNote>
        </>
      }
    >
      <OnboardingHeadline
        arrive={shortcut === null}
        title={
          firstName ? t("Welcome, {name}.", { name: firstName }) : t("Welcome.")
        }
        turn={
          isPersonalOnboarding
            ? organizationName
              ? t("{team} is waiting.", { team: organizationName })
              : t("Your team is waiting.")
            : t("Tell it who you are.")
        }
        lede={
          voiceLede ??
          (isPersonalOnboarding
            ? t(
                "A couple of details, so your teammates' Collabute knows who you are."
              )
            : t(
                "Three quick details, so your teammate knows who it's working with."
              ))
        }
      />

      <AnimatePresence initial={false}>
        {error ? (
          <motion.div key="error" {...REVEAL} className="overflow-hidden">
            <div
              role="alert"
              className="mt-6 rounded-[12px] border border-destructive/25 bg-destructive/10 px-4 py-3 text-small text-destructive"
            >
              {error}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="mt-9">
        <OnboardingForm
          initialName={userName ?? ""}
          organizationName={isPersonalOnboarding ? organizationName : undefined}
          onSubmit={handleSubmit}
          onFieldChange={handleFieldChange}
          isSubmitting={isSubmitting}
        />
      </div>
    </OnboardingShell>
  );
}
