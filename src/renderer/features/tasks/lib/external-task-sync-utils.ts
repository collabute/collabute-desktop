import { t } from "@renderer/lib/i18n";

export const EXTERNAL_TASK_STALE_MS = 15 * 60 * 1000;
export const EXTERNAL_TASK_AUTO_SYNC_THROTTLE_MS = 10 * 60 * 1000;
export const EXTERNAL_TASK_PAGE_SIZE = 100;

type ExternalTasksPageSlice = {
  tasks: unknown[];
  total: number;
};

export function getExternalTasksNextPageParam(
  lastPage: ExternalTasksPageSlice,
  allPages: ExternalTasksPageSlice[],
  lastPageParam: number,
  pageSize: number = EXTERNAL_TASK_PAGE_SIZE
): number | undefined {
  if (lastPage.tasks.length === 0) return undefined;

  const loadedCount = allPages.reduce(
    (sum, page) => sum + page.tasks.length,
    0
  );
  if (loadedCount >= lastPage.total) return undefined;

  if (lastPage.tasks.length < pageSize) return undefined;

  return lastPageParam + lastPage.tasks.length;
}

export function isExternalTaskSyncStale(
  lastSyncedAt: string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!lastSyncedAt) return true;
  const syncedAt = Date.parse(lastSyncedAt);
  if (Number.isNaN(syncedAt)) return true;
  return nowMs - syncedAt > EXTERNAL_TASK_STALE_MS;
}

export function formatLastSyncedLabel(
  lastSyncedAt: string | null
): string | null {
  if (!lastSyncedAt) return null;
  const syncedAt = Date.parse(lastSyncedAt);
  if (Number.isNaN(syncedAt)) return null;

  const diffMs = Date.now() - syncedAt;
  const diffMinutes = Math.floor(diffMs / 60_000);
  if (diffMinutes < 1) return t("Last synced just now");
  if (diffMinutes < 60)
    return t("Last synced {count}m ago", { count: diffMinutes });

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24)
    return t("Last synced {count}h ago", { count: diffHours });

  const diffDays = Math.floor(diffHours / 24);
  return t("Last synced {count}d ago", { count: diffDays });
}

export type ExternalTaskSyncButtonState = {
  disabled: boolean;
  label: string;
};

/**
 * Sync buttons queue an async backend sync — the POST returns immediately
 * with { status: 'queued' }. Reflect both phases: the queueing request
 * itself, then the backend run reported by the sync-status poll.
 */
export function externalTaskSyncButtonState(options: {
  idleLabel: string;
  isQueueing: boolean;
  inProgress: boolean;
}): ExternalTaskSyncButtonState {
  if (options.isQueueing) return { disabled: true, label: t("Queueing…") };
  if (options.inProgress) return { disabled: true, label: t("Syncing…") };
  return { disabled: false, label: options.idleLabel };
}
