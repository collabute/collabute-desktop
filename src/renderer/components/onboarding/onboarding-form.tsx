import { useState } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { cn } from "../../lib/utils";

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
  onFieldChange: (field: "name" | "companyName" | "role", value: string) => void;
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
  });

  const effectiveRole = selectedRole === "Other" ? customRole : selectedRole;
  const isValid = name.length >= 2 && companyName.length >= 2 && effectiveRole.length >= 2;
  
  // Validation helpers
  const nameError = touched.name && name.length < 2;
  const companyError = touched.companyName && companyName.length < 2;
  const roleError = touched.role && effectiveRole.length < 2;

  const handleNameChange = (value: string) => {
    setName(value);
    onFieldChange("name", value);
    if (!touched.name) setTouched((prev) => ({ ...prev, name: true }));
  };

  const handleCompanyChange = (value: string) => {
    setCompanyName(value);
    onFieldChange("companyName", value);
    if (!touched.companyName) setTouched((prev) => ({ ...prev, companyName: true }));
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
    setTouched({ name: true, companyName: true, role: true });
    if (!isValid) return;
    onSubmit({ name, companyName, role: effectiveRole });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <div className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="name" className="text-sm font-medium text-foreground">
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
            <label htmlFor="company" className="text-sm font-medium text-foreground">
              Company name
            </label>
            {!organizationName && touched.companyName && companyName.length > 0 && (
              <span className="text-xs text-muted-foreground">
                {companyName.length}/100
              </span>
            )}
          </div>
          {organizationName ? (
            <div className="px-3 py-2 bg-neutral-800/50 border border-neutral-700 rounded-md text-sm text-neutral-300">
              {organizationName}
            </div>
          ) : (
            <Input
              id="company"
              value={companyName}
              onChange={(e) => handleCompanyChange(e.target.value)}
              onBlur={() => setTouched((prev) => ({ ...prev, companyName: true }))}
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
          <label className="text-sm font-medium text-foreground">Your role</label>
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

      <Button type="submit" disabled={!isValid || isSubmitting} className="w-full">
        {isSubmitting ? "Setting up..." : "Continue"}
      </Button>
    </form>
  );
}
