import type { AuthUser } from "@shared/types";
import { SupportRequestForm } from "@renderer/features/support/components/support-request-form";

interface SupportSettingsProps {
  user: AuthUser | null;
  onViewRequests?: () => void;
}

export function SupportSettings({ user, onViewRequests }: SupportSettingsProps) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h3 className="text-label">Support</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Send a support request with the context our team needs to help you.
        </p>
      </div>

      <SupportRequestForm
        user={user}
        surface="settings-support"
        onViewRequests={onViewRequests}
      />
    </div>
  );
}
