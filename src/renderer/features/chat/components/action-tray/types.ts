import type {
  Artifact,
  BulkTaskPreviewArtifactData,
  CalendarEventPreviewArtifactData,
  SchedulePreviewArtifactData,
  ConnectPromptArtifactData,
  EmailPreviewArtifactData,
  IntegrationType,
  NotionPagePreviewArtifactData,
  TaskPreviewArtifactData,
} from "@renderer/features/chat/components/types";

export interface ChatActionOption {
  id: string;
  label: string;
  description?: string;
  metadata?: Record<string, unknown>;
}

interface ChatActionBase {
  pendingId: string;
  title: string;
  description?: string;
  required?: boolean;
  expiresAt?: string;
  sourceTool?: string;
}

export interface ChatSingleSelectAction extends ChatActionBase {
  kind: "single_select";
  options: ChatActionOption[];
  submitLabel?: string;
}

export interface ChatConfirmAction extends ChatActionBase {
  kind: "confirm";
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "default" | "warning";
}

export interface ChatReviewArtifactAction extends ChatActionBase {
  kind: "review_artifact";
  artifact: Artifact;
  approveLabel?: string;
  cancelLabel?: string;
  reviewLabel?: string;
}

export interface ChatConnectAction extends ChatActionBase {
  kind: "connect";
  integrationType: IntegrationType;
  integrationName: string;
  data?: ConnectPromptArtifactData;
  actionLabel?: string;
}

export type ChatAction =
  | ChatSingleSelectAction
  | ChatConfirmAction
  | ChatReviewArtifactAction
  | ChatConnectAction;

export type ChatActionSubmission =
  | {
      kind: "single_select";
      pendingId: string;
      optionId: string;
      optionLabel?: string;
    }
  | {
      kind: "confirm";
      pendingId: string;
      confirmed: boolean;
    }
  | {
      kind: "connect";
      integrationType: IntegrationType;
      data?: ConnectPromptArtifactData;
    };

type MessageWithArtifacts = {
  role: "user" | "assistant";
  artifacts?: Artifact[];
};

function toChatAction(artifact: Artifact): ChatAction | null {
  if (artifact.status !== "complete" || !artifact.data) {
    return null;
  }

  const data = artifact.data as {
    type?: string;
    pendingId?: string;
    title?: string;
    description?: string;
    required?: boolean;
    expiresAt?: string;
    originTool?: string;
    options?: ChatActionOption[];
    message?: string;
    integrationType?: IntegrationType;
    integrationName?: string;
    confirmationState?: string;
  };

  // Skip actions that have already been resolved
  if (
    data.confirmationState === "done" ||
    data.confirmationState === "cancelled"
  ) {
    return null;
  }

  if (data.type === "disambiguation_prompt" && data.pendingId && data.title) {
    return {
      kind: "single_select",
      pendingId: data.pendingId,
      title: data.title,
      description: data.description,
      required: data.required,
      expiresAt: data.expiresAt,
      sourceTool: data.originTool ?? artifact.toolName,
      options: data.options ?? [],
      submitLabel: "Continue",
    };
  }

  if (artifact.type === "task_preview") {
    const taskData = artifact.data as TaskPreviewArtifactData;
    if (!taskData.pendingId) {
      return null;
    }

    if (taskData.notConnected) {
      return null;
    }

    return {
      kind: "review_artifact",
      pendingId: taskData.pendingId,
      title:
        taskData.action === "update"
          ? "Review task changes"
          : taskData.action === "assign"
            ? "Review task assignment"
            : "Review task before creating",
      description:
        taskData.task?.title ??
        taskData.taskIdentifier ??
        "Check the task details before continuing.",
      sourceTool: artifact.toolName,
      artifact,
      approveLabel:
        taskData.action === "create"
          ? "Create task"
          : taskData.action === "assign"
            ? "Approve assignment"
            : "Approve changes",
      cancelLabel: "Cancel",
      reviewLabel: "Review details",
    };
  }

  if (artifact.type === "bulk_task_preview") {
    const bulkData = artifact.data as BulkTaskPreviewArtifactData;
    if (!bulkData.pendingId) {
      return null;
    }

    if (bulkData.notConnected) {
      return null;
    }

    const previewTitles = bulkData.tasks
      .slice(0, 2)
      .map((task) => task.title)
      .filter(Boolean);
    const previewSuffix =
      bulkData.tasks.length > 2 ? ` and ${bulkData.tasks.length - 2} more` : "";

    return {
      kind: "review_artifact",
      pendingId: bulkData.pendingId,
      title:
        bulkData.action === "update"
          ? `Review ${bulkData.count} task updates`
          : `Review ${bulkData.count} tasks before creating`,
      description:
        previewTitles.length > 0
          ? `${previewTitles.join(", ")}${previewSuffix}`
          : "Check the task list before continuing.",
      sourceTool: artifact.toolName,
      artifact,
      approveLabel:
        bulkData.action === "update" ? "Approve updates" : "Create all",
      cancelLabel: "Cancel",
      reviewLabel: "Review details",
    };
  }

  if (artifact.type === "calendar_event_preview") {
    const calendarData = artifact.data as CalendarEventPreviewArtifactData;
    if (!calendarData.pendingId) {
      return null;
    }

    if (calendarData.notConnected) {
      return null;
    }

    return {
      kind: "review_artifact",
      pendingId: calendarData.pendingId,
      title:
        calendarData.action === "update"
          ? "Review calendar event changes"
          : "Review calendar event before creating",
      description:
        calendarData.event?.title ??
        "Check the event details before continuing.",
      sourceTool: artifact.toolName,
      artifact,
      approveLabel:
        calendarData.action === "update" ? "Approve update" : "Create event",
      cancelLabel: "Cancel",
      reviewLabel: "Review details",
    };
  }

  if (artifact.type === "schedule_preview") {
    const scheduleData = artifact.data as SchedulePreviewArtifactData;
    if (!scheduleData.pendingId) {
      return null;
    }

    return {
      kind: "review_artifact",
      pendingId: scheduleData.pendingId,
      title: "Review automation before creating",
      description:
        scheduleData.schedule?.name ??
        "Check the automation details before continuing.",
      sourceTool: artifact.toolName,
      artifact,
      approveLabel: "Create automation",
      cancelLabel: "Cancel",
      reviewLabel: "Review details",
    };
  }

  if (artifact.type === "email_preview") {
    const emailData = artifact.data as EmailPreviewArtifactData;
    if (!emailData.pendingId) {
      return null;
    }

    if (emailData.notConnected) {
      return null;
    }

    const recipientCount = emailData.email?.to?.length ?? 0;
    const recipientLabel =
      recipientCount > 0
        ? `${recipientCount} recipient${recipientCount === 1 ? "" : "s"}`
        : "draft recipients";

    return {
      kind: "review_artifact",
      pendingId: emailData.pendingId,
      title: "Review email before sending",
      description:
        emailData.email?.subject?.trim() ||
        `Check the draft and ${recipientLabel}.`,
      sourceTool: artifact.toolName,
      artifact,
      approveLabel: "Send email",
      cancelLabel: "Cancel",
      reviewLabel: "Review details",
    };
  }

  if (artifact.type === "notion_page_preview") {
    const notionData = artifact.data as NotionPagePreviewArtifactData;
    if (!notionData.pendingId) {
      return null;
    }

    if (notionData.notConnected) {
      return null;
    }

    const isCreate = notionData.action === "create" || !notionData.action;
    const isRow = notionData.page?.parent?.kind === "data_source";
    const title = isCreate
      ? isRow
        ? "Review Notion row before adding"
        : "Review Notion page before creating"
      : notionData.action === "append"
        ? "Review Notion content before appending"
        : "Review Notion property changes";

    return {
      kind: "review_artifact",
      pendingId: notionData.pendingId,
      title,
      description:
        notionData.page?.title ??
        notionData.page?.pageTitle ??
        "Check the Notion changes before continuing.",
      sourceTool: artifact.toolName,
      artifact,
      approveLabel: isCreate
        ? isRow
          ? "Add row"
          : "Create page"
        : notionData.action === "append"
          ? "Append content"
          : "Update properties",
      cancelLabel: "Cancel",
      reviewLabel: "Review details",
    };
  }

  if (artifact.type === "company_brain_preview") {
    const brainData = artifact.data as {
      pendingId?: string;
      action?: "ingest" | "correct" | "remove";
      source?: { title?: string };
      proposed?: { title?: string };
      destructive?: boolean;
    };
    if (!brainData.pendingId) {
      return null;
    }

    const action = brainData.action ?? "ingest";
    const title =
      action === "remove"
        ? "Remove source from the company brain?"
        : action === "correct"
          ? "Apply this company brain correction?"
          : "Add this source to the company brain?";
    const sourceTitle =
      brainData.source?.title ??
      brainData.proposed?.title ??
      "Review the organization-wide memory change before continuing.";

    return {
      kind: "confirm",
      pendingId: brainData.pendingId,
      title,
      description: sourceTitle,
      sourceTool: artifact.toolName,
      confirmLabel:
        action === "remove"
          ? "Remove source"
          : action === "correct"
            ? "Apply correction"
            : "Add source",
      cancelLabel: "Cancel",
      tone:
        action === "remove" || brainData.destructive ? "warning" : "default",
    };
  }

  if (artifact.type === "connect_prompt") {
    return null;
  }

  return null;
}

export function getLatestPendingChatAction(
  messages: MessageWithArtifacts[]
): ChatAction | null {
  for (
    let messageIndex = messages.length - 1;
    messageIndex >= 0;
    messageIndex -= 1
  ) {
    const message = messages[messageIndex];
    if (message.role !== "assistant" || !message.artifacts?.length) {
      continue;
    }

    for (
      let artifactIndex = message.artifacts.length - 1;
      artifactIndex >= 0;
      artifactIndex -= 1
    ) {
      const action = toChatAction(message.artifacts[artifactIndex]);
      if (action) {
        return action;
      }
    }
  }

  return null;
}

export function shouldSuppressInlineChatActionArtifact(artifact: {
  type: string;
  toolName: string;
  status?: Artifact["status"];
  data?: Artifact["data"];
}): boolean {
  return (
    toChatAction({
      id: "inline-chat-action",
      type: artifact.type as Artifact["type"],
      status: artifact.status ?? "complete",
      toolName: artifact.toolName,
      data: artifact.data,
    }) !== null
  );
}

const REVIEW_ARTIFACT_TYPES = new Set<string>([
  "task_preview",
  "bulk_task_preview",
  "calendar_event_preview",
  "schedule_preview",
  "email_preview",
  "notion_page_preview",
  "company_brain_preview",
]);

/**
 * True once an artifact that used to be suppressed inline (shown only in the
 * action tray while pending) has been confirmed or cancelled. The assistant's
 * trailing text asking the user to confirm was written before that decision
 * and never updates, so once this is true it reads as stale/duplicated next
 * to the now-visible resolved card and should be hidden.
 */
export function isResolvedReviewArtifact(artifact: {
  type: string;
  status?: Artifact["status"];
  data?: Artifact["data"];
}): boolean {
  if (artifact.status !== "complete" || !artifact.data) {
    return false;
  }
  if (!REVIEW_ARTIFACT_TYPES.has(artifact.type)) {
    return false;
  }

  const data = artifact.data as {
    pendingId?: string;
    confirmationState?: string;
  };

  return (
    Boolean(data.pendingId) &&
    (data.confirmationState === "done" ||
      data.confirmationState === "cancelled")
  );
}
