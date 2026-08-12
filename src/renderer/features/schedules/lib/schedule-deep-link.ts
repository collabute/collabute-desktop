import type { InboxNotification } from "@shared/types";

export interface ScheduleDeepLink {
  scheduleId: string;
  runId?: string;
}

/** Resolve a schedule deep-link from inbox actionUrl or metadata. */
export function resolveScheduleDeepLink(
  notification: Pick<InboxNotification, "actionUrl" | "metadata">
): ScheduleDeepLink | null {
  const metadata = notification.metadata;
  const scheduleIdFromMeta =
    metadata &&
    typeof metadata === "object" &&
    typeof metadata.scheduleId === "string"
      ? metadata.scheduleId
      : null;
  const runIdFromMeta =
    metadata &&
    typeof metadata === "object" &&
    typeof metadata.runId === "string"
      ? metadata.runId
      : null;
  const scheduleMatch = notification.actionUrl?.match(
    /^\/schedules\/([^/?#]+)/
  );
  const scheduleId = scheduleIdFromMeta ?? scheduleMatch?.[1] ?? null;

  if (!scheduleId) return null;
  return {
    scheduleId,
    runId: runIdFromMeta ?? undefined,
  };
}

export function isScheduleNotification(
  notification: Pick<InboxNotification, "metadata" | "actionUrl">
): boolean {
  const metadata = notification.metadata;
  const kind =
    metadata && typeof metadata === "object" && typeof metadata.kind === "string"
      ? metadata.kind
      : null;
  if (kind === "schedule_run" || kind === "schedule_run_failed") return true;
  return resolveScheduleDeepLink(notification) !== null;
}
