import { t } from "@renderer/lib/i18n";
import { Button } from "@renderer/components/ui/button";
import { externalTaskSyncButtonState } from "@renderer/features/tasks/lib/external-task-sync-utils";

type IntegrationSyncButtonsProps = {
  /** Sync request (POST → queued) currently in flight. */
  isQueueing: boolean;
  /** Backend sync running, per the sync-status poll. */
  inProgress: boolean;
  onSync: (fullSync: boolean) => void;
};

export function IntegrationSyncButtons({
  isQueueing,
  inProgress,
  onSync,
}: IntegrationSyncButtonsProps) {
  const state = externalTaskSyncButtonState({
    idleLabel: t("Sync now"),
    isQueueing,
    inProgress,
  });

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        size="xs"
        type="button"
        disabled={state.disabled}
        onClick={() => onSync(false)}
      >
        {state.label}
      </Button>
      <Button
        variant="ghost"
        size="xs"
        type="button"
        disabled={state.disabled}
        onClick={() => onSync(true)}
      >
        {t("Full resync")}
      </Button>
    </div>
  );
}
