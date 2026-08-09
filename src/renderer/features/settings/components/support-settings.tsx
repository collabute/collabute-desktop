import type { AuthUser } from "@shared/types";
import { PostHogSupportPanel } from "@renderer/features/support/components/posthog-support-panel";

interface SupportSettingsProps {
  user: AuthUser | null;
}

export function SupportSettings({ user }: SupportSettingsProps) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h3 className="text-label">Support</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Send a support request with the context our team needs, or view your
          conversation history.
        </p>
      </div>

      <PostHogSupportPanel user={user} surface="settings" />
    </div>
  );
}
