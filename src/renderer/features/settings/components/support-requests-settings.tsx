import type { AuthUser } from "@shared/types";
import { SupportRequestsPanel } from "@renderer/features/support/components/support-requests-panel";

interface SupportRequestsSettingsProps {
  user: AuthUser | null;
}

export function SupportRequestsSettings({ user }: SupportRequestsSettingsProps) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h3 className="text-label">My requests</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          View replies and add updates to your support requests.
        </p>
      </div>

      <SupportRequestsPanel user={user} surface="settings-support-requests" />
    </div>
  );
}
