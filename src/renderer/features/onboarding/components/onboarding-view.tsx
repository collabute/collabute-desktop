import { useState, useCallback } from "react";
import { OnboardingForm } from "./onboarding-form";
import { MemoryPreviewCard } from "./memory-preview-card";
import {
  OnboardingHeadline,
  OnboardingShell,
  SceneNote,
} from "./onboarding-shell";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { ONBOARDING_EVENTS } from "@renderer/lib/analytics/events";
import type { OnboardingCompletionResult } from "@shared/lib/onboarding";
import { t } from "@renderer/lib/i18n";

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
      data: { name: string; companyName: string; role: string }
    ) => {
      try {
        trackEvent(ONBOARDING_EVENTS.COMPLETED_STEP, {
          step: "profile",
        });
      } catch (trackingError) {
        console.warn("[Onboarding] Failed to track completion:", trackingError);
      }

      await Promise.resolve(onComplete(result, data));
    },
    [onComplete]
  );

  const handleSubmit = async (data: {
    name: string;
    companyName: string;
    role: string;
  }) => {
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
        await completeOnboardingFlow(result, data);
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

  return (
    <OnboardingShell
      step="profile"
      aside={
        <>
          <MemoryPreviewCard
            name={formData.name}
            companyName={formData.companyName}
            role={formData.role}
            acceptedLegal={formData.acceptedLegal}
          />
          <SceneNote className="max-w-[340px]">
            <p className="font-display text-[22px] font-light italic leading-snug tracking-[-0.01em]">
              {t(
                "“A teammate with a memory. It picks up what the team drops.”"
              )}
            </p>
          </SceneNote>
        </>
      }
    >
      <OnboardingHeadline
        title={
          firstName ? t("Welcome, {name}.", { name: firstName }) : t("Welcome.")
        }
        turn={
          isPersonalOnboarding
            ? organizationName
              ? t("{team} is waiting.", { team: organizationName })
              : t("Your team is waiting.")
            : t("Let's set up your desk.")
        }
        lede={
          isPersonalOnboarding
            ? t(
                "A couple of details, so your teammates' Collabute knows who you are."
              )
            : t(
                "Three quick details, so your teammate knows who it's working with."
              )
        }
      />

      {error && (
        <div
          role="alert"
          className="mt-6 rounded-[12px] border border-destructive/25 bg-destructive/10 px-4 py-3 text-small text-destructive"
        >
          {error}
        </div>
      )}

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
