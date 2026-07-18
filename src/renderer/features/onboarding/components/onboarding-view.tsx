import { useState, useCallback } from "react";
import { OnboardingForm } from "./onboarding-form";
import { OnboardingGraph } from "./onboarding-graph";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { ONBOARDING_EVENTS } from "@renderer/lib/analytics/events";
import type { OnboardingCompletionResult } from "@shared/lib/onboarding";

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
        const errorMsg = result.error ?? "Failed to complete onboarding";
        if (errorMsg.includes("network") || errorMsg.includes("fetch")) {
          setError(
            "Connection failed. Please check your internet connection and try again."
          );
        } else if (
          errorMsg.includes("validation") ||
          errorMsg.includes("invalid")
        ) {
          setError("Please check your input and try again.");
        } else if (/^Error:\s*\d{3}$/.test(errorMsg)) {
          setError("Something went wrong. Please try again in a moment.");
        } else {
          setError(errorMsg);
        }
      }
    } catch (err) {
      const error = err instanceof Error ? err.message : "An error occurred";
      if (error.includes("network") || error.includes("fetch")) {
        setError(
          "Connection failed. Please check your internet connection and try again."
        );
      } else if (/^Error:\s*\d{3}$/.test(error)) {
        setError("Something went wrong. Please try again in a moment.");
      } else {
        setError(error);
      }
    } finally {
      if (shouldResetSubmitting) {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <div className="flex h-screen w-full bg-background">
      {/* Left side - Form / Steps */}
      <div className="w-[40%] flex flex-col justify-center overflow-y-auto min-h-0 px-12 py-8">
        {/* Progress indicator */}
        <div className="absolute top-8 left-12">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="text-foreground font-medium">Profile Setup</span>
          </div>
        </div>
        <div className="max-w-md mx-auto w-full">
          <div className="mb-8">
            <h1 className="text-2xl font-semibold text-foreground mb-2">
              Welcome to {organizationName ?? "Collabute"}
            </h1>
            <p className="text-sm text-muted-foreground">
              {isPersonalOnboarding
                ? "You've been invited to join the team. Let's set up your profile."
                : "Let's set up your workspace. This helps us personalize your experience."}
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-destructive/10 border border-destructive/20 text-destructive text-sm rounded">
              {error}
            </div>
          )}

          <OnboardingForm
            initialName={userName ?? ""}
            organizationName={
              isPersonalOnboarding ? organizationName : undefined
            }
            onSubmit={handleSubmit}
            onFieldChange={handleFieldChange}
            isSubmitting={isSubmitting}
          />
        </div>
      </div>

      {/* Right side - profile completion visual */}
      <div className="w-[60%] p-4">
        <OnboardingGraph
          userName={formData.name}
          companyName={formData.companyName}
          role={formData.role}
          acceptedLegal={formData.acceptedLegal}
        />
      </div>
    </div>
  );
}
