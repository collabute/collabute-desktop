import type {
  Artifact,
  BulkTaskPreviewArtifactData,
  CalendarEventPreviewArtifactData,
  ConnectPromptArtifactData,
  EmailPreviewArtifactData,
  IntegrationType,
  TaskPreviewArtifactData,
} from "../types";
import { getTaskProviderDisplay } from "../../../lib/task-provider-display";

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
      const provider = getTaskProviderDisplay(taskData.providerType);
      return {
        kind: "connect",
        pendingId: taskData.pendingId,
        title: `Connect ${provider.name} to continue`,
        description:
          `Collabute needs access to ${provider.name} before it can complete this task action.`,
        sourceTool: artifact.toolName,
        integrationType: provider.analyticsKey as IntegrationType,
        integrationName: provider.name,
        actionLabel: `Connect ${provider.name}`,
      };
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
      const provider = getTaskProviderDisplay(bulkData.providerType);
      return {
        kind: "connect",
        pendingId: bulkData.pendingId,
        title: `Connect ${provider.name} to continue`,
        description:
          bulkData.action === "update"
            ? `Collabute needs access to ${provider.name} before it can update these tasks.`
            : `Collabute needs access to ${provider.name} before it can create these tasks.`,
        sourceTool: artifact.toolName,
        integrationType: provider.analyticsKey as IntegrationType,
        integrationName: provider.name,
        actionLabel: `Connect ${provider.name}`,
      };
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
      return {
        kind: "connect",
        pendingId: calendarData.pendingId,
        title: "Connect Google Calendar to continue",
        description:
          "Collabute needs access to Google Calendar before it can complete this event action.",
        sourceTool: artifact.toolName,
        integrationType: "google",
        integrationName: "Google Calendar",
        actionLabel: "Connect Google Calendar",
      };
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

  if (artifact.type === "email_preview") {
    const emailData = artifact.data as EmailPreviewArtifactData;
    if (!emailData.pendingId) {
      return null;
    }

    if (emailData.notConnected) {
      return {
        kind: "connect",
        pendingId: emailData.pendingId,
        title: "Connect Gmail to continue",
        description:
          "Collabute needs access to Gmail before it can send this email.",
        sourceTool: artifact.toolName,
        integrationType: "gmail",
        integrationName: "Gmail",
        actionLabel: "Connect Gmail",
      };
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

  if (artifact.type === "connect_prompt") {
    const connectData = artifact.data as ConnectPromptArtifactData;
    if (!connectData.notConnected) {
      return null;
    }

    return {
      kind: "connect",
      pendingId: artifact.id,
      title: `Connect ${connectData.integrationName} to continue`,
      description: connectData.message,
      sourceTool: artifact.toolName,
      integrationType: connectData.integrationType,
      integrationName: connectData.integrationName,
      actionLabel: `Connect ${connectData.integrationName}`,
    };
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
