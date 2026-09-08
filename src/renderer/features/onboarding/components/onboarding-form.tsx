import { useState } from "react";
import { Button } from "@renderer/components/ui/button";
import { Input } from "@renderer/components/ui/input";
import { cn } from "@renderer/lib/utils";

const ROLE_OPTIONS = [
  "CEO",
  "CTO",
  "Founder",
  "Engineering Manager",
  "Product Manager",
  "Engineer",
  "Designer",
  "Other",
] as const;

interface OnboardingFormProps {
  initialName?: string;
  organizationName?: string;
  onSubmit: (data: { name: string; companyName: string; role: string }) => void;
  onFieldChange: (
    field: "name" | "companyName" | "role" | "acceptedLegal",
    value: string | boolean
  ) => void;
  isSubmitting?: boolean;
}

export function OnboardingForm({
  initialName = "",
  organizationName,
  onSubmit,
  onFieldChange,
  isSubmitting = false,
}: OnboardingFormProps) {
  const [name, setName] = useState(initialName);
  const [companyName, setCompanyName] = useState(organizationName ?? "");
  const [selectedRole, setSelectedRole] = useState("");
  const [customRole, setCustomRole] = useState("");
  const [touched, setTouched] = useState({
    name: false,
    companyName: false,
    role: false,
    legal: false,
  });
  const [acceptedLegal, setAcceptedLegal] = useState(false);

  const effectiveRole = selectedRole === "Other" ? customRole : selectedRole;
  const isValid =
    name.length >= 2 &&
    companyName.length >= 2 &&
    effectiveRole.length >= 2 &&
    acceptedLegal;

  // Validation helpers
  const nameError = touched.name && name.length < 2;
  const companyError = touched.companyName && companyName.length < 2;
  const roleError = touched.role && effectiveRole.length < 2;
  const legalError = touched.legal && !acceptedLegal;

  const handleNameChange = (value: string) => {
    setName(value);
    onFieldChange("name", value);
    if (!touched.name) setTouched((prev) => ({ ...prev, name: true }));
  };

  const handleCompanyChange = (value: string) => {
    setCompanyName(value);
    onFieldChange("companyName", value);
    if (!touched.companyName)
      setTouched((prev) => ({ ...prev, companyName: true }));
  };

  const handleRoleSelect = (role: string) => {
    setSelectedRole(role);
    if (!touched.role) setTouched((prev) => ({ ...prev, role: true }));
    if (role !== "Other") {
      onFieldChange("role", role);
    }
  };

  const handleCustomRoleChange = (value: string) => {
    setCustomRole(value);
    onFieldChange("role", value);
    if (!touched.role) setTouched((prev) => ({ ...prev, role: true }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Mark all fields as touched on submit attempt
    setTouched({ name: true, companyName: true, role: true, legal: true });
    if (!isValid) return;
    onSubmit({ name, companyName, role: effectiveRole });
  };

  const handleOpenExternalLink = (
    e: React.MouseEvent<HTMLAnchorElement>,
    url: string
  ) => {
    e.preventDefault();
    void window.collabute.shell.openExternal(url);
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <div className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="name"
              className="text-sm font-medium text-foreground"
            >
              Your name
            </label>
            {touched.name && name.length > 0 && (
              <span className="text-xs text-muted-foreground">
                {name.length}/100
              </span>
            )}
          </div>
          <Input
            id="name"
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            onBlur={() => setTouched((prev) => ({ ...prev, name: true }))}
            placeholder="Enter your name"
            autoFocus
            className={cn(nameError && "border-destructive")}
          />
          {nameError && (
            <p className="text-xs text-destructive">
              Name must be at least 2 characters
            </p>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="company"
              className="text-sm font-medium text-foreground"
            >
              Company name
            </label>
            {!organizationName &&
              touched.companyName &&
              companyName.length > 0 && (
                <span className="text-xs text-muted-foreground">
                  {companyName.length}/100
                </span>
              )}
          </div>
          {organizationName ? (
            <div className="px-3 py-2 bg-muted/50 border border-border rounded-[var(--radius-control)] text-sm text-muted-foreground">
              {organizationName}
            </div>
          ) : (
            <Input
              id="company"
              value={companyName}
              onChange={(e) => handleCompanyChange(e.target.value)}
              onBlur={() =>
                setTouched((prev) => ({ ...prev, companyName: true }))
              }
              placeholder="Enter your company name"
              className={cn(companyError && "border-destructive")}
            />
          )}
          {!organizationName && companyError && (
            <p className="text-xs text-destructive">
              Company name must be at least 2 characters
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-foreground">
            Your role
          </label>
          <div className="flex flex-wrap gap-2">
            {ROLE_OPTIONS.map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => handleRoleSelect(role)}
                className={cn(
                  "px-3 py-1.5 text-xs rounded-none border transition-colors",
                  selectedRole === role
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background border-border hover:bg-muted"
                )}
              >
                {role}
              </button>
            ))}
          </div>

          {selectedRole === "Other" && (
            <div>
              <Input
                value={customRole}
                onChange={(e) => handleCustomRoleChange(e.target.value)}
                onBlur={() => setTouched((prev) => ({ ...prev, role: true }))}
                placeholder="Enter your role"
                className={cn("mt-2", roleError && "border-destructive")}
              />
              {touched.role && customRole.length > 0 && (
                <span className="text-xs text-muted-foreground mt-1 block">
                  {customRole.length}/100
                </span>
              )}
            </div>
          )}

          {roleError && (
            <p className="text-xs text-destructive">
              Please select or enter your role
            </p>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <label className="flex items-start gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={acceptedLegal}
            onChange={(e) => {
              setAcceptedLegal(e.target.checked);
              onFieldChange("acceptedLegal", e.target.checked);
              if (!touched.legal)
                setTouched((prev) => ({ ...prev, legal: true }));
            }}
            onBlur={() => setTouched((prev) => ({ ...prev, legal: true }))}
            className={cn(
              "mt-0.5 h-4 w-4 rounded border border-border bg-background",
              legalError && "border-destructive"
            )}
          />
          <span>
            I agree to the{" "}
            <a
              href="https://collabute.ai/terms-and-conditions"
              onClick={(e) =>
                handleOpenExternalLink(
                  e,
                  "https://collabute.ai/terms-and-conditions"
                )
              }
              className="text-foreground underline underline-offset-2 hover:text-primary"
            >
              Terms and Conditions
            </a>{" "}
            and{" "}
            <a
              href="https://collabute.ai/privacy-policy"
              onClick={(e) =>
                handleOpenExternalLink(e, "https://collabute.ai/privacy-policy")
              }
              className="text-foreground underline underline-offset-2 hover:text-primary"
            >
              Privacy Policy
            </a>
            .
          </span>
        </label>
        {legalError && (
          <p className="text-xs text-destructive">
            You must accept the Terms and Privacy Policy to continue.
          </p>
        )}
      </div>

      <Button
        type="submit"
        disabled={!isValid || isSubmitting}
        className="w-full"
      >
        {isSubmitting ? "Setting up..." : "Continue"}
      </Button>
    </form>
  );
}
