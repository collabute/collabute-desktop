import type { Artifact } from "@renderer/features/chat/components/types";
import type {
  BulkTaskPreviewArtifactData,
  CalendarEventPreviewArtifactData,
  EmailPreviewArtifactData,
  NotionPagePreviewArtifactData,
  SchedulePreviewArtifactData,
  TaskPreviewArtifactData,
} from "@renderer/features/chat/components/types";
import { formatScheduleSpec } from "@renderer/features/schedules/lib/schedule-display";
import { getTaskActionProvider } from "@renderer/features/tasks/lib/task-provider-display";

export interface ReviewArtifactPresentation {
  title: string;
  description?: string;
  badge?: string;
}

function formatCalendarRange(start?: string, end?: string): string {
  if (!start) return "";
  try {
    const startLabel = new Intl.DateTimeFormat(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(start));
    if (!end) return startLabel;
    const endLabel = new Intl.DateTimeFormat(undefined, {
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
  if (name) return `${name} ${noun}`;
  return noun === "task" ? "Task" : "Tasks";
}

export function getReviewArtifactPresentation(
  artifact: Artifact
): ReviewArtifactPresentation | null {
  switch (artifact.type) {
    case "schedule_preview": {
      const data = artifact.data as SchedulePreviewArtifactData;
      const schedule = data.schedule;
      return {
        title: schedule?.name?.trim() || "Untitled routine",
        description: [
          formatScheduleSpec(schedule?.scheduleSpec, schedule?.timezone),
          schedule?.timezone,
        ]
          .filter(Boolean)
          .join(" · "),
        badge:
          schedule?.kind === "RECURRING" ? "Recurring" : "One-shot",
      };
    }
    case "task_preview": {
      const data = artifact.data as TaskPreviewArtifactData;
      const title =
        data.task?.title?.trim() ||
        data.taskIdentifier?.trim() ||
        "Untitled task";
      const parts = [
        data.action === "create"
          ? "New task"
          : data.action === "assign"
            ? "Assignment"
            : "Update",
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
            ? `${firstTitle} + ${data.count - 1} more`
            : firstTitle || `${data.count} tasks`,
        description:
          data.action === "update"
            ? `${data.count} task updates`
            : `${data.count} new tasks`,
        badge: taskBadge(data.providerType, "tasks"),
      };
    }
    case "calendar_event_preview": {
      const data = artifact.data as CalendarEventPreviewArtifactData;
      const event = data.event;
      return {
        title: event?.title?.trim() || "Untitled event",
        description: formatCalendarRange(event?.startTime, event?.endTime),
        badge:
          data.provider === "google" ? "Google Calendar" : "Outlook Calendar",
      };
    }
    case "email_preview": {
      const data = artifact.data as EmailPreviewArtifactData;
      const recipientCount = data.email?.to?.length ?? 0;
      return {
        title: data.email?.subject?.trim() || "Untitled email",
        description:
          recipientCount > 0
            ? `${recipientCount} recipient${recipientCount === 1 ? "" : "s"}`
            : undefined,
        badge: "Email",
      };
    }
    case "notion_page_preview": {
      const data = artifact.data as NotionPagePreviewArtifactData;
      const isRow = data.page?.parent?.kind === "data_source";
      return {
        title:
          data.page?.title?.trim() ||
          data.page?.pageTitle?.trim() ||
          "Untitled page",
        description:
          data.action === "append"
            ? "Append content"
            : data.action === "update_properties"
              ? "Update properties"
              : isRow
                ? "New row"
                : "New page",
        badge: "Notion",
      };
    }
    default:
      return null;
  }
}
