import { t } from "@renderer/lib/i18n";
import type { AuthUser } from "@shared/types";
import { SettingsSection } from "./settings-ui";
import { SupportRequestForm } from "@renderer/features/support/components/support-request-form";

interface SupportSettingsProps {
  user: AuthUser | null;
  onViewRequests?: () => void;
}

export function SupportSettings({
  user,
  onViewRequests,
}: SupportSettingsProps) {
  return (
    <SettingsSection
      label={t("New request")}
      description={t(
        "Tell us what happened. We send the context our team needs along with it."
      )}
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
