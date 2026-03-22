import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { useState, useCallback, useRef } from "react";
import { Button } from "../ui/button";
import { OnboardingForm } from "./onboarding-form";
import { OnboardingGraph } from "./onboarding-graph";
import { IntegrationsSetupStep } from "./integrations-setup-step";
import { trackEvent } from "../../lib/analytics/tracker";
import { ONBOARDING_EVENTS } from "../../lib/analytics/events";

type FinalizingAction = "continue" | "skip";

interface OnboardingViewProps {
  userName?: string;
  organizationName?: string;
  isPersonalOnboarding?: boolean;
  onComplete: () => void | Promise<void>;
}

export function OnboardingView({
  userName,
  organizationName,
  isPersonalOnboarding = false,
  onComplete,
}: OnboardingViewProps) {
  const [step, setStep] = useState<"profile" | "integrations">("profile");
  const [formData, setFormData] = useState({
    name: userName ?? "",
    companyName: organizationName ?? "",
    role: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSkipping, setIsSkipping] = useState(false);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [finalizingAction, setFinalizingAction] =
    useState<FinalizingAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const finalizingRef = useRef(false);

  const handleFieldChange = useCallback(
    (field: "name" | "companyName" | "role", value: string) => {
      setFormData((prev) => ({ ...prev, [field]: value }));
    },
    []
  );

  const handleSubmit = async (data: {
    name: string;
    companyName: string;
    role: string;
  }) => {
    setIsSubmitting(true);
    setError(null);

    try {
      const result = isPersonalOnboarding
        ? await window.collabute.onboarding.completePersonal({
            name: data.name,
            role: data.role,
          })
        : await window.collabute.onboarding.complete(data);

      if (result.success) {
        setStep("integrations");
        trackEvent(ONBOARDING_EVENTS.COMPLETED_STEP, {
          step: "profile",
        });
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
      setIsSubmitting(false);
    }
  };

  const handleSkip = async () => {
    setIsSkipping(true);
    setError(null);

    try {
      const result = await window.collabute.onboarding.skip();

      if (result.success) {
        await onComplete();
      } else {
        const errorMsg = result.error ?? "Failed to skip onboarding";
        setError(
          /^Error:\s*\d{3}$/.test(errorMsg)
            ? "Something went wrong. Please try again in a moment."
            : errorMsg
        );
      }
    } catch (err) {
      const error = err instanceof Error ? err.message : "An error occurred";
      setError(
        /^Error:\s*\d{3}$/.test(error)
          ? "Something went wrong. Please try again in a moment."
          : error
      );
    } finally {
      setIsSkipping(false);
    }
  };

  const handleFinalizeIntegrations = useCallback(
    async (action: FinalizingAction) => {
      if (finalizingRef.current) {
        return;
      }

      finalizingRef.current = true;
      setIsFinalizing(true);
      setFinalizingAction(action);
      setError(null);

      if (action === "skip") {
        trackEvent(ONBOARDING_EVENTS.SKIPPED_STEP, {
          step: "integrations",
          reason: "slack_onboarding_skipped",
        });
      }

      try {
        await Promise.resolve(onComplete());
      } catch (err) {
        finalizingRef.current = false;
        setIsFinalizing(false);
        setFinalizingAction(null);
        setError(err instanceof Error ? err.message : "An error occurred");
      }
    },
    [onComplete]
  );

  const handleSkipIntegrations = async () => {
    await handleFinalizeIntegrations("skip");
  };

  return (
    <div className="flex h-screen w-full bg-background">
      {/* Left side - Form / Steps */}
      <div className="w-[40%] flex flex-col justify-center overflow-y-auto min-h-0 px-12 py-8">
        {/* Progress indicator */}
        <div className="absolute top-8 left-12">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="text-foreground font-medium">
              {step === "profile" ? "Profile Setup" : "Connect Integrations"}
            </span>
          </div>
        </div>
        {step === "profile" && (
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

            <div className="mt-4 flex justify-center">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleSkip}
                disabled={isSkipping || isSubmitting}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                {isSkipping ? "Skipping..." : "Skip for now"}
              </Button>
            </div>
          </div>
        )}

        {step === "integrations" && (
          <div className="max-w-md mx-auto w-full">
            {error && (
              <div className="mb-4 p-3 bg-destructive/10 border border-destructive/20 text-destructive text-sm rounded">
                {error}
              </div>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setStep("profile");
                trackEvent(ONBOARDING_EVENTS.CLICKED_BACK, {
                  step: "integrations",
                });
              }}
              disabled={isFinalizing}
              className="mb-4 -ml-2"
            >
              <HugeiconsIcon icon={ArrowLeft01Icon} weight="regular" className="h-4 w-4 mr-1.5" />
              Back
            </Button>
            <IntegrationsSetupStep
              onComplete={() => handleFinalizeIntegrations("continue")}
              onSkip={handleSkipIntegrations}
              isFinalizing={isFinalizing}
              finalizingAction={finalizingAction}
            />
          </div>
        )}
      </div>

      {/* Right side - 3D Graph */}
      <div className="w-[60%] p-4">
        <OnboardingGraph
          userName={formData.name}
          companyName={formData.companyName}
          role={formData.role}
        />
      </div>
    </div>
  );
}
