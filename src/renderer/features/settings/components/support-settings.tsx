import type { AuthUser } from "@shared/types";
import { SettingsSection } from "./settings-ui";
import { SupportRequestForm } from "@renderer/features/support/components/support-request-form";

interface SupportSettingsProps {
  user: AuthUser | null;
  onViewRequests?: () => void;
}

export function SupportSettings({ user, onViewRequests }: SupportSettingsProps) {
  return (
    <SettingsSection
      label="New request"
      description="Tell us what happened. We send the context our team needs along with it."
      bare
    >
      <SupportRequestForm
        user={user}
        surface="settings-support"
        onViewRequests={onViewRequests}
      />
    </SettingsSection>
  );
}
