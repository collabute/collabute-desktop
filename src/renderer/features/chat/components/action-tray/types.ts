import type {
  Artifact,
  BulkTaskPreviewArtifactData,
  CalendarEventPreviewArtifactData,
  BookingActionPreviewArtifactData,
  SchedulePreviewArtifactData,
  ConnectPromptArtifactData,
  ConnectorActionPreviewArtifactData,
  EmailPreviewArtifactData,
  IntegrationType,
  NotionPagePreviewArtifactData,
  TaskPreviewArtifactData,
} from "@renderer/features/chat/components/types";
import { t } from "@renderer/lib/i18n";
import { getReviewArtifactPresentation } from "./action-tray-display";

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
  badge?: string;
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
      submitLabel: t("Continue"),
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

    const presentation = getReviewArtifactPresentation(artifact);

    return {
      kind: "review_artifact",
      pendingId: taskData.pendingId,
      title: presentation?.title ?? t("Untitled task"),
      description: presentation?.description,
      badge: presentation?.badge,
      sourceTool: artifact.toolName,
      artifact,
      approveLabel:
        taskData.action === "create"
          ? t("Create task")
          : taskData.action === "assign"
            ? t("Approve assignment")
            : t("Approve changes"),
      cancelLabel: t("Cancel"),
      reviewLabel: t("Review details"),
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

    const presentation = getReviewArtifactPresentation(artifact);

    return {
      kind: "review_artifact",
      pendingId: bulkData.pendingId,
      title:
        presentation?.title ?? t("{count} tasks", { count: bulkData.count }),
      description: presentation?.description,
      badge: presentation?.badge,
      sourceTool: artifact.toolName,
      artifact,
      approveLabel:
        bulkData.action === "update" ? t("Approve updates") : t("Create all"),
      cancelLabel: t("Cancel"),
      reviewLabel: t("Review details"),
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

    const presentation = getReviewArtifactPresentation(artifact);

    return {
      kind: "review_artifact",
      pendingId: calendarData.pendingId,
      title: presentation?.title ?? t("Untitled event"),
      description: presentation?.description,
      badge: presentation?.badge,
      sourceTool: artifact.toolName,
      artifact,
      approveLabel:
        calendarData.action === "update"
          ? t("Approve update")
          : calendarData.action === "delete"
            ? t("Delete event")
            : t("Create event"),
      cancelLabel: t("Cancel"),
      reviewLabel: t("Review details"),
    };
  }

  if (artifact.type === "booking_action_preview") {
    const bookingData = artifact.data as BookingActionPreviewArtifactData;
    if (!bookingData.pendingId || bookingData.error) {
      return null;
    }

    const presentation = getReviewArtifactPresentation(artifact);

    return {
      kind: "review_artifact",
      pendingId: bookingData.pendingId,
      title: presentation?.title ?? t("Booking"),
      description: presentation?.description,
      badge: presentation?.badge,
      sourceTool: artifact.toolName,
      artifact,
      approveLabel:
        bookingData.action === "book_meeting"
          ? t("Book meeting")
          : bookingData.action === "cancel"
            ? t("Cancel booking")
            : bookingData.action === "reschedule"
              ? t("Reschedule")
              : t("Create link"),
      cancelLabel: t("Cancel"),
      reviewLabel: t("Review details"),
    };
  }

  if (artifact.type === "schedule_preview") {
    const scheduleData = artifact.data as SchedulePreviewArtifactData;
    if (!scheduleData.pendingId) {
      return null;
    }

    const presentation = getReviewArtifactPresentation(artifact);

    return {
      kind: "review_artifact",
      pendingId: scheduleData.pendingId,
      title: presentation?.title ?? t("Untitled routine"),
      description: presentation?.description,
      badge: presentation?.badge,
      sourceTool: artifact.toolName,
      artifact,
      approveLabel: t("Start routine"),
      cancelLabel: t("Cancel"),
      reviewLabel: t("Review details"),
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

    const presentation = getReviewArtifactPresentation(artifact);

    return {
      kind: "review_artifact",
      pendingId: emailData.pendingId,
      title: presentation?.title ?? t("Untitled email"),
      description: presentation?.description,
      badge: presentation?.badge,
      sourceTool: artifact.toolName,
      artifact,
      approveLabel: t("Send email"),
      cancelLabel: t("Cancel"),
      reviewLabel: t("Review details"),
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

    const presentation = getReviewArtifactPresentation(artifact);
    const isCreate = notionData.action === "create" || !notionData.action;
    const isRow = notionData.page?.parent?.kind === "data_source";

    return {
      kind: "review_artifact",
      pendingId: notionData.pendingId,
      title: presentation?.title ?? t("Untitled page"),
      description: presentation?.description,
      badge: presentation?.badge,
      sourceTool: artifact.toolName,
      artifact,
      approveLabel: isCreate
        ? isRow
          ? t("Add row")
          : t("Create page")
        : notionData.action === "append"
          ? t("Append content")
          : t("Update properties"),
      cancelLabel: t("Cancel"),
      reviewLabel: t("Review details"),
    };
  }

  if (artifact.type === "connector_action_preview") {
    const connectorData = artifact.data as ConnectorActionPreviewArtifactData;
    if (!connectorData.pendingId) {
      return null;
    }

    const presentation = getReviewArtifactPresentation(artifact);

    return {
      kind: "review_artifact",
      pendingId: connectorData.pendingId,
      title: presentation?.title ?? t("Run action"),
      description: presentation?.description,
      badge: presentation?.badge,
      sourceTool: artifact.toolName,
      artifact,
      approveLabel: t("Confirm"),
      cancelLabel: t("Cancel"),
      reviewLabel: t("Review details"),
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
        ? t("Remove source from the company brain?")
        : action === "correct"
          ? t("Apply this company brain correction?")
          : t("Add this source to the company brain?");
    const sourceTitle =
      brainData.source?.title ??
      brainData.proposed?.title ??
      t("Review the organization-wide memory change before continuing.");

    return {
      kind: "confirm",
      pendingId: brainData.pendingId,
      title,
      description: sourceTitle,
      sourceTool: artifact.toolName,
      confirmLabel:
        action === "remove"
          ? t("Remove source")
          : action === "correct"
            ? t("Apply correction")
            : t("Add source"),
      cancelLabel: t("Cancel"),
      tone:
        action === "remove" || brainData.destructive ? "warning" : "default",
    };
  }

  if (artifact.type === "connect_prompt") {
    return null;
  }

  if (artifact.type === "implementation_preview") {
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

/** Every action still waiting on the user, oldest first. */
export function getPendingChatActions(
  messages: MessageWithArtifacts[]
): ChatAction[] {
  const actions: ChatAction[] = [];
  const seen = new Set<string>();
  for (const message of messages) {
    if (message.role !== "assistant" || !message.artifacts?.length) continue;
    for (const artifact of message.artifacts) {
      const action = toChatAction(artifact);
      if (!action || seen.has(action.pendingId)) continue;
      const state = (
        artifact.data as { confirmationState?: string } | undefined
      )?.confirmationState;
      if (state && state !== "pending") continue;
      seen.add(action.pendingId);
      actions.push(action);
    }
  }
  return actions;
}

/**
 * Approvals used to be pulled out of the thread into a tray above the
 * composer. They now stay inline where the agent proposed them (the composer
 * only shows a pointer), so nothing is suppressed.
 */
export function shouldSuppressInlineChatActionArtifact(_artifact: {
  type: string;
  toolName: string;
  status?: Artifact["status"];
  data?: Artifact["data"];
}): boolean {
  return false;
}

const REVIEW_ARTIFACT_TYPES = new Set<string>([
  "task_preview",
  "bulk_task_preview",
  "calendar_event_preview",
  "booking_action_preview",
  "schedule_preview",
  "email_preview",
  "notion_page_preview",
  "connector_action_preview",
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
