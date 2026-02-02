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
  onSubmit: (data: { name: string; companyName: string; role: string }) => void;
  onFieldChange: (field: "name" | "companyName" | "role", value: string) => void;
  isSubmitting?: boolean;
}

export function OnboardingForm({
  initialName = "",
  onSubmit,
  onFieldChange,
  isSubmitting = false,
}: OnboardingFormProps) {
  const [name, setName] = useState(initialName);
  const [companyName, setCompanyName] = useState("");
  const [selectedRole, setSelectedRole] = useState("");
  const [customRole, setCustomRole] = useState("");

  const effectiveRole = selectedRole === "Other" ? customRole : selectedRole;
  const isValid = name.length >= 2 && companyName.length >= 2 && effectiveRole.length >= 2;

  const handleNameChange = (value: string) => {
    setName(value);
    onFieldChange("name", value);
  };

  const handleCompanyChange = (value: string) => {
    setCompanyName(value);
    onFieldChange("companyName", value);
  };

  const handleRoleSelect = (role: string) => {
    setSelectedRole(role);
    if (role !== "Other") {
      onFieldChange("role", role);
    }
  };

  const handleCustomRoleChange = (value: string) => {
    setCustomRole(value);
    onFieldChange("role", value);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) return;
    onSubmit({ name, companyName, role: effectiveRole });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <div className="space-y-4">
        <div className="space-y-2">
          <label htmlFor="name" className="text-sm font-medium text-foreground">
            Your name
          </label>
          <Input
            id="name"
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="Enter your name"
            autoFocus
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="company" className="text-sm font-medium text-foreground">
            Company name
          </label>
          <Input
            id="company"
            value={companyName}
            onChange={(e) => handleCompanyChange(e.target.value)}
            placeholder="Enter your company name"
          />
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
            <Input
              value={customRole}
              onChange={(e) => handleCustomRoleChange(e.target.value)}
              placeholder="Enter your role"
              className="mt-2"
            />
          )}
        </div>
      </div>

      <Button type="submit" disabled={!isValid || isSubmitting} className="w-full">
        {isSubmitting ? "Setting up..." : "Continue"}
      </Button>
    </form>
  );
}
