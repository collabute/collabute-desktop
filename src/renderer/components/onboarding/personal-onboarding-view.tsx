import { useState } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

interface PersonalOnboardingViewProps {
  userName?: string;
  organizationName?: string;
  onComplete: () => void;
}

export function PersonalOnboardingView({
  userName,
  organizationName,
  onComplete,
}: PersonalOnboardingViewProps) {
  const [name, setName] = useState(userName ?? "");
  const [role, setRole] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim() || !role.trim()) return;

    setIsSubmitting(true);
    setError(null);

    try {
      const result = await window.collabute.onboarding.completePersonal({
        name: name.trim(),
        role: role.trim(),
      });

      if (result.success) {
        onComplete();
      } else {
        const errorMsg = result.error ?? "Failed to complete setup";
        // Provide more specific error messages
        if (errorMsg.includes("network") || errorMsg.includes("fetch")) {
          setError("Connection failed. Please check your internet connection and try again.");
        } else if (errorMsg.includes("validation") || errorMsg.includes("invalid")) {
          setError("Please check your input and try again.");
        } else {
          setError(errorMsg);
        }
      }
    } catch (err) {
      const error = err instanceof Error ? err.message : "An error occurred";
      if (error.includes("network") || error.includes("fetch")) {
        setError("Connection failed. Please check your internet connection and try again.");
      } else {
        setError(error);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex h-screen flex-col w-full bg-background">
      {/* Draggable header bar */}
      <div className="h-8 w-full drag-region shrink-0" />
      
      <div className="flex flex-1 items-center justify-center">
        <div className="max-w-md w-full px-8">
        <div className="mb-8">
          <h1 className="text-2xl font-semibold text-foreground mb-2">
            Welcome to {organizationName ?? "Collabute"}
          </h1>
          <p className="text-sm text-muted-foreground">
            You've been invited to join the team. Let's set up your profile.
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-destructive/10 border border-destructive/20 text-destructive text-sm rounded">
            {error}
          </div>
        )}

        {organizationName && (
          <div className="mb-4">
            <label className="block text-sm font-medium text-muted-foreground mb-1.5">
              Organization
            </label>
            <div className="px-3 py-2 bg-neutral-800/50 border border-neutral-700 rounded-md text-sm text-neutral-300">
              {organizationName}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="personal-name"
              className="block text-sm font-medium text-muted-foreground mb-1.5"
            >
              Your name
            </label>
            <Input
              id="personal-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your name"
              disabled={isSubmitting}
              minLength={2}
              maxLength={100}
              required
            />
          </div>

          <div>
            <label
              htmlFor="personal-role"
              className="block text-sm font-medium text-muted-foreground mb-1.5"
            >
              Your role
            </label>
            <Input
              id="personal-role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g. Product Manager, Engineer"
              disabled={isSubmitting}
              minLength={2}
              maxLength={100}
              required
            />
          </div>

          <Button
            type="submit"
            className="w-full"
            disabled={isSubmitting || !name.trim() || !role.trim()}
          >
            {isSubmitting ? "Setting up..." : "Get Started"}
          </Button>
        </form>
        </div>
      </div>
    </div>
  );
}
