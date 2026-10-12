import { t } from "@renderer/lib/i18n";
import type { AuthUser } from "@shared/types";
import { SettingsSection } from "./settings-ui";
import { SupportRequestsPanel } from "@renderer/features/support/components/support-requests-panel";

interface SupportRequestsSettingsProps {
  user: AuthUser | null;
}

export function SupportRequestsSettings({
  user,
}: SupportRequestsSettingsProps) {
  return (
    <SettingsSection
      label={t("My requests")}
      description={t("Replies from the team, and anything you want to add.")}
      bare
    >
      <SupportRequestsPanel user={user} surface="settings-support-requests" />
    </SettingsSection>
  );
}
