import { useState, useCallback } from "react";
import { OnboardingForm } from "./onboarding-form";
import { OnboardingGraph } from "./onboarding-graph";
import { SlackSetupStep } from "./slack-setup-step";

type OnboardingStep = "profile" | "slack";

interface OnboardingViewProps {
  userName?: string;
  onComplete: () => void;
}

export function OnboardingView({ userName, onComplete }: OnboardingViewProps) {
  const [step, setStep] = useState<OnboardingStep>("profile");
  const [formData, setFormData] = useState({
    name: userName ?? "",
    companyName: "",
    role: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      const result = await window.collabute.onboarding.complete(data);

      if (result.success) {
        setStep("slack");
      } else {
        setError(result.error ?? "Failed to complete onboarding");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex h-screen w-full bg-background">
      {/* Left side - Form / Steps */}
      <div className="w-[40%] flex flex-col justify-center px-12 py-8">
        {step === "profile" && (
          <div className="max-w-md mx-auto w-full">
            <div className="mb-8">
              <h1 className="text-2xl font-semibold text-foreground mb-2">
                Welcome to Collabute
              </h1>
              <p className="text-sm text-muted-foreground">
                Let's set up your workspace. This helps us personalize your
                experience.
              </p>
            </div>

            {error && (
              <div className="mb-4 p-3 bg-destructive/10 border border-destructive/20 text-destructive text-sm rounded">
                {error}
              </div>
            )}

            <OnboardingForm
              initialName={userName ?? ""}
              onSubmit={handleSubmit}
              onFieldChange={handleFieldChange}
              isSubmitting={isSubmitting}
            />
          </div>
        )}

        {step === "slack" && (
          <SlackSetupStep
            onComplete={onComplete}
            onSkip={onComplete}
          />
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
