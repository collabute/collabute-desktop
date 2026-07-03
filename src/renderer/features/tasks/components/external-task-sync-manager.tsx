import { useEffect, useRef } from "react";
import type { TaskProviderType } from "@shared/types";
import { toast } from "@renderer/lib/toast";
import {
  EXTERNAL_TASK_AUTO_SYNC_THROTTLE_MS,
  formatLastSyncedLabel,
} from "@renderer/features/tasks/lib/external-task-sync-utils";
import {
  shouldAutoSyncExternalTasks,
  useExternalTasksSyncStatus,
  useSyncExternalTasks,
} from "@renderer/features/tasks/hooks/use-external-task-queries";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { JIRA_EVENTS, LINEAR_EVENTS } from "@renderer/lib/analytics/events";

type ExternalTaskSyncManagerProps = {
  enabled: boolean;
  providerType?: TaskProviderType;
};

export function ExternalTaskSyncManager({
  enabled,
  providerType,
}: ExternalTaskSyncManagerProps) {
  const syncTasks = useSyncExternalTasks(providerType);
  const { data: syncStatus } = useExternalTasksSyncStatus(enabled, providerType);
  const wasInProgressRef = useRef(false);
  const lastAutoSyncAttemptRef = useRef(0);

  useEffect(() => {
    if (!enabled || !providerType || !syncStatus) return;

    const now = Date.now();
    const canAutoSync =
      now - lastAutoSyncAttemptRef.current > EXTERNAL_TASK_AUTO_SYNC_THROTTLE_MS;

    if (
      canAutoSync &&
      shouldAutoSyncExternalTasks({
        enabled: true,
        inProgress: syncStatus.inProgress,
        lastSyncedAt: syncStatus.lastSyncedAt,
        nowMs: now,
      })
    ) {
      lastAutoSyncAttemptRef.current = now;
      syncTasks.mutate({
        providerType,
        fullSync: !syncStatus.lastSyncedAt,
      });
    }
  }, [enabled, providerType, syncStatus, syncTasks]);

  useEffect(() => {
    if (!syncStatus) return;

    if (wasInProgressRef.current && !syncStatus.inProgress) {
      const events =
        providerType === "JIRA" ? JIRA_EVENTS : LINEAR_EVENTS;

      if (syncStatus.lastSyncError) {
        trackEvent(events.SYNC_FAILED, {
          errorMessage: syncStatus.lastSyncError,
        });
        toast.error(
          syncStatus.lastSyncError.includes("expired") ||
            syncStatus.lastSyncError.includes("Reconnect")
            ? "Task sync failed — reconnect your integration in Settings"
            : syncStatus.lastSyncError
        );
      } else {
        trackEvent(events.SYNC_COMPLETED, {});
        const label = formatLastSyncedLabel(syncStatus.lastSyncedAt);
        toast.success(
          label
            ? `Tasks synced · ${label.replace("Last synced ", "")}`
            : "Tasks synced"
        );
      }
    }

    wasInProgressRef.current = syncStatus.inProgress;
  }, [providerType, syncStatus]);

  useEffect(() => {
    const handleFocus = () => {
      if (!enabled || !providerType || !syncStatus) return;
      const now = Date.now();
      if (
        now - lastAutoSyncAttemptRef.current <=
        EXTERNAL_TASK_AUTO_SYNC_THROTTLE_MS
      ) {
        return;
      }
      if (
        shouldAutoSyncExternalTasks({
          enabled: true,
          inProgress: syncStatus.inProgress,
          lastSyncedAt: syncStatus.lastSyncedAt,
          nowMs: now,
        })
      ) {
        lastAutoSyncAttemptRef.current = now;
        syncTasks.mutate({ providerType, fullSync: !syncStatus.lastSyncedAt });
      }
    };

    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [enabled, providerType, syncStatus, syncTasks]);

  return null;
}
