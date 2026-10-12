import type {
  NormalizedTaskPriority,
  NormalizedTaskStatus,
} from "@shared/types";
import { t } from "@renderer/lib/i18n";

export const TASK_STATUS_LABELS: Record<NormalizedTaskStatus, string> = {
  BACKLOG: t("Backlog"),
  TODO: t("To do"),
  IN_PROGRESS: t("In progress"),
  IN_REVIEW: t("In review"),
  DONE: t("Done"),
  CANCELLED: t("Cancelled"),
};

export const TASK_PRIORITY_LABELS: Record<NormalizedTaskPriority, string> = {
  URGENT: t("Urgent"),
  HIGH: t("High"),
  MEDIUM: t("Medium"),
  LOW: t("Low"),
  NONE: t("No priority"),
};

/** Display label for a priority value; unknown values pass through as-is. */
export function getTaskPriorityLabel(priority: string): string {
  return (
    TASK_PRIORITY_LABELS[priority.toUpperCase() as NormalizedTaskPriority] ??
    priority
  );
}

/** Short relative time for task cards: "Just now", "5m ago", "Yesterday". */
export function formatTaskRelativeTime(dateStr: string): string {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return t("Just now");
  if (diffMins < 60) return t("{count}m ago", { count: diffMins });
  if (diffHours < 24) return t("{count}h ago", { count: diffHours });
  if (diffDays === 1) return t("Yesterday");
  return t("{count}d ago", { count: diffDays });
}
