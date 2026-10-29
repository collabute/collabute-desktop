import type { Artifact } from "@renderer/features/chat/components/types";
import type {
  BookingActionPreviewArtifactData,
  BulkTaskPreviewArtifactData,
  CalendarEventPreviewArtifactData,
  ConnectorActionPreviewArtifactData,
  EmailPreviewArtifactData,
  NotionPagePreviewArtifactData,
  SchedulePreviewArtifactData,
  TaskPreviewArtifactData,
} from "@renderer/features/chat/components/types";
import { getIntlLocale, t } from "@renderer/lib/i18n";
import { formatScheduleSpec } from "@renderer/features/schedules/lib/schedule-display";
import { getTaskActionProvider } from "@renderer/features/tasks/lib/task-provider-display";
import {
  connectorActionLabel,
  connectorProviderName,
  connectorTitleArgument,
} from "@renderer/features/chat/lib/connector-action-display";

export interface ReviewArtifactPresentation {
  title: string;
  description?: string;
  badge?: string;
}

function formatCalendarRange(start?: string, end?: string): string {
  if (!start) return "";
  try {
    const startLabel = new Intl.DateTimeFormat(getIntlLocale(), {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(start));
    if (!end) return startLabel;
    const endLabel = new Intl.DateTimeFormat(getIntlLocale(), {
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(end));
    return `${startLabel} – ${endLabel}`;
  } catch {
    return start;
  }
}

function taskBadge(
  providerType: string | undefined,
  noun: "task" | "tasks"
): string {
  const name = getTaskActionProvider(providerType).name;
  if (name) {
    return noun === "task"
      ? t("{name} task", { name })
      : t("{name} tasks", { name });
  }
  return noun === "task" ? t("Task") : t("Tasks");
}

export function getReviewArtifactPresentation(
  artifact: Artifact
): ReviewArtifactPresentation | null {
  switch (artifact.type) {
    case "schedule_preview": {
      const data = artifact.data as SchedulePreviewArtifactData;
      const schedule = data.schedule;
      return {
        title: schedule?.name?.trim() || t("Untitled routine"),
        description: [
          formatScheduleSpec(schedule?.scheduleSpec, schedule?.timezone),
          schedule?.timezone,
        ]
          .filter(Boolean)
          .join(" · "),
        badge: schedule?.kind === "RECURRING" ? t("Recurring") : t("One-shot"),
      };
    }
    case "task_preview": {
      const data = artifact.data as TaskPreviewArtifactData;
      const title =
        data.task?.title?.trim() ||
        data.taskIdentifier?.trim() ||
        t("Untitled task");
      const parts = [
        data.action === "create"
          ? t("New task")
          : data.action === "assign"
            ? t("Assignment")
            : t("Update"),
        data.task?.assigneeName ?? data.proposedAssignee?.name,
      ].filter(Boolean);
      return {
        title,
        description: parts.join(" · "),
        badge: taskBadge(data.providerType, "task"),
      };
    }
    case "bulk_task_preview": {
      const data = artifact.data as BulkTaskPreviewArtifactData;
      const firstTitle = data.tasks[0]?.title?.trim();
      return {
        title:
          firstTitle && data.count > 1
            ? t("{title} + {count} more", {
                title: firstTitle,
                count: data.count - 1,
              })
            : firstTitle || t("{count} tasks", { count: data.count }),
        description:
          data.action === "update"
            ? t("{count} task updates", { count: data.count })
            : t("{count} new tasks", { count: data.count }),
        badge: taskBadge(data.providerType, "tasks"),
      };
    }
    case "calendar_event_preview": {
      const data = artifact.data as CalendarEventPreviewArtifactData;
      const event = data.event;
      return {
        title: event?.title?.trim() || t("Untitled event"),
        description: formatCalendarRange(event?.startTime, event?.endTime),
        badge:
          data.provider === "google"
            ? "Google Calendar"
            : data.provider === "caldav"
              ? data.calendarName?.trim() || "CalDAV Calendar"
              : "Outlook Calendar",
      };
    }
    case "booking_action_preview": {
      const data = artifact.data as BookingActionPreviewArtifactData;
      const isExisting =
        data.action === "cancel" || data.action === "reschedule";
      return {
        title:
          (isExisting ? data.bookingTitle?.trim() : undefined) ||
          data.eventTypeName?.trim() ||
          t("Booking"),
        description:
          data.action === "create_scheduling_link"
            ? t("Scheduling link")
            : formatCalendarRange(
                data.action === "cancel"
                  ? (data.currentStartTime ?? data.startTime)
                  : data.startTime,
                data.action === "cancel" ? undefined : data.endTime
              ) || undefined,
        badge: data.provider === "calcom" ? "Cal.com" : "Calendly",
      };
    }
    case "email_preview": {
      const data = artifact.data as EmailPreviewArtifactData;
      const recipientCount = data.email?.to?.length ?? 0;
      return {
        title: data.email?.subject?.trim() || t("Untitled email"),
        description:
          recipientCount > 0
            ? recipientCount === 1
              ? t("1 recipient")
              : t("{count} recipients", { count: recipientCount })
            : undefined,
        badge: t("Email"),
      };
    }
    case "notion_page_preview": {
      const data = artifact.data as NotionPagePreviewArtifactData;
      const isRow = data.page?.parent?.kind === "data_source";
      return {
        title:
          data.page?.title?.trim() ||
          data.page?.pageTitle?.trim() ||
          t("Untitled page"),
        description:
          data.action === "append"
            ? t("Append content")
            : data.action === "update_properties"
              ? t("Update properties")
              : isRow
                ? t("New row")
                : t("New page"),
        badge: "Notion",
      };
    }
    case "connector_action_preview": {
      const data = artifact.data as ConnectorActionPreviewArtifactData;
      const action = connectorActionLabel(data.toolName ?? "");
      const titled = connectorTitleArgument(data.arguments);
      return {
        title: titled?.value ?? action,
        description: titled ? action : undefined,
        badge: connectorProviderName(data),
      };
    }
    default:
      return null;
  }
}
