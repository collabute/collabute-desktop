import type {
  HomeChatAssistantConfirmationArtifactType,
  HomeChatAssistantConfirmationDisplayPart,
  HomeChatAssistantConfirmationReceiptDisplayPart,
  HomeChatDisplayPart,
  HomeChatFollowUpSuggestionsDisplayPart,
  HomeChatGeneratedArtifactDisplayPart,
  HomeChatMessage,
  HomeChatSyncMessage,
} from "@shared/types";
import type {
  Artifact,
  ChatMessage,
} from "@renderer/features/chat/components/types";
import type { PastedTextContext } from "./pasted-text";
import {
  getConfirmationReceiptMetadata,
  getHiddenAssistantTextChunkIds,
} from "./chat-confirmation";
import {
  buildGeneratedArtifactDisplayParts,
  restoreGeneratedArtifact,
} from "./generated-file-artifacts";
import {
  macAgentJobRefsOf,
  macAgentJobTextKey,
  restoreMacAgentJobArtifacts,
  type MacAgentJobAnchor,
} from "./mac-agent-job";
import { t } from "@renderer/lib/i18n";

export function buildPastedTextDisplayParts(
  pastedTexts?: PastedTextContext[]
): HomeChatDisplayPart[] | undefined {
  if (!pastedTexts?.length) return undefined;

  return pastedTexts.map(({ label, text }) => ({
    type: "pasted_text",
    label,
    text,
  }));
}

export function buildUserDisplayParts(
  pastedTexts?: PastedTextContext[],
  attachedDocuments?: Array<{ id: string; name: string }>
): HomeChatDisplayPart[] | undefined {
  const parts: HomeChatDisplayPart[] = [
    ...(attachedDocuments ?? []).map(
      ({ id, name }): HomeChatDisplayPart => ({
        type: "attached_document",
        documentId: id,
        name,
      })
    ),
    ...(buildPastedTextDisplayParts(pastedTexts) ?? []),
  ];
  return parts.length ? parts : undefined;
}

function cloneDisplayParts(
  displayParts?: HomeChatDisplayPart[]
): HomeChatDisplayPart[] | undefined {
  if (!displayParts?.length) return undefined;

  return displayParts.map((part) =>
    part.type === "assistant_confirmation"
      ? { ...part, preview: { ...part.preview } }
      : part.type === "follow_up_suggestions"
        ? { ...part, suggestions: [...part.suggestions] }
        : { ...part }
  );
}

const PERSISTABLE_CONFIRMATION_ARTIFACT_TYPES =
  new Set<HomeChatAssistantConfirmationArtifactType>([
    "company_brain_preview",
    "task_preview",
    "bulk_task_preview",
    "calendar_event_preview",
    "booking_action_preview",
    "schedule_preview",
    "email_preview",
    "notion_page_preview",
  ]);

const PERSISTABLE_CONFIRMATION_ACTIONS = new Set<
  NonNullable<HomeChatAssistantConfirmationDisplayPart["preview"]["action"]>
>([
  "ingest",
  "correct",
  "remove",
  "create",
  "update",
  "assign",
  "append",
  "update_properties",
  "delete",
  "cancel",
  "book_meeting",
  "create_scheduling_link",
  "reschedule",
]);

export const RESTORED_APPROVAL_REGENERATION_MESSAGE =
  "This approval cannot be resumed safely after reload. Ask the assistant to regenerate the preview.";

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function getString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function getPendingConfirmationDisplayPart(
  artifact: Artifact
): HomeChatAssistantConfirmationDisplayPart | undefined {
  if (
    artifact.status !== "complete" ||
    !PERSISTABLE_CONFIRMATION_ARTIFACT_TYPES.has(
      artifact.type as HomeChatAssistantConfirmationArtifactType
    )
  ) {
    return undefined;
  }

  const data = asRecord(artifact.data);
  const pendingId = getString(data?.pendingId);
  const state = getString(data?.confirmationState);
  if (
    !data ||
    !pendingId ||
    (state !== undefined && state !== "pending" && state !== "executing")
  ) {
    return undefined;
  }

  const actionCandidate = getString(data.action);
  const action =
    actionCandidate &&
    PERSISTABLE_CONFIRMATION_ACTIONS.has(
      actionCandidate as NonNullable<
        HomeChatAssistantConfirmationDisplayPart["preview"]["action"]
      >
    )
      ? (actionCandidate as NonNullable<
          HomeChatAssistantConfirmationDisplayPart["preview"]["action"]
        >)
      : undefined;
  const source = asRecord(data.source) ?? asRecord(data.proposed);
  const task = asRecord(data.task);
  const event = asRecord(data.event);
  const email = asRecord(data.email);
  const page = asRecord(data.page);
  const tasks = Array.isArray(data.tasks)
    ? data.tasks.map(asRecord).filter(Boolean)
    : [];
  const title =
    getString(source?.title) ??
    getString(task?.title) ??
    getString(event?.title) ??
    getString(email?.subject) ??
    getString(page?.title) ??
    getString(page?.pageTitle) ??
    getString(tasks[0]?.title) ??
    getString(data.bookingTitle) ??
    getString(data.eventTypeName) ??
    getString(data.taskIdentifier);
  const description =
    getString(data.description) ??
    getString(task?.description) ??
    (tasks.length > 1
      ? t("{count} pending items", { count: tasks.length })
      : undefined);

  return {
    type: "assistant_confirmation",
    pendingId,
    artifactType: artifact.type as HomeChatAssistantConfirmationArtifactType,
    toolName: artifact.toolName,
    preview: {
      ...(action ? { action } : {}),
      ...(title ? { title } : {}),
      ...(description ? { description } : {}),
      ...(getString(data.providerType)
        ? { providerType: getString(data.providerType) }
        : {}),
      ...(data.destructive === true ? { destructive: true } : {}),
      requiresConfirmation: true,
    },
    confirmationState: "pending",
  };
}

function buildPendingConfirmationDisplayParts(
  message: ChatMessage
): HomeChatAssistantConfirmationDisplayPart[] | undefined {
  if (message.role !== "assistant" || !message.artifacts?.length) {
    return undefined;
  }

  const parts = message.artifacts
    .map(getPendingConfirmationDisplayPart)
    .filter((part): part is HomeChatAssistantConfirmationDisplayPart =>
      Boolean(part)
    );
  return parts.length > 0 ? parts : undefined;
}

function restorePendingConfirmationArtifact(
  part: HomeChatAssistantConfirmationDisplayPart
): Artifact | undefined {
  if (part.artifactType !== "company_brain_preview") {
    return undefined;
  }

  const commonData: Record<string, unknown> = {
    type: part.artifactType,
    pendingId: part.pendingId,
    confirmationState: "pending",
    requiresConfirmation: true,
    ...(part.preview.action ? { action: part.preview.action } : {}),
    ...(part.preview.providerType
      ? { providerType: part.preview.providerType }
      : {}),
    ...(part.preview.destructive ? { destructive: true } : {}),
  };

  commonData.source = part.preview.title
    ? { title: part.preview.title }
    : undefined;

  return {
    id: `restored-confirmation-${part.pendingId}`,
    type: part.artifactType,
    status: "complete",
    toolName: part.toolName,
    data: commonData,
  };
}

/**
 * Persist text, receipts, follow-up chips, and created files. Other tool
 * parts stay session-only (Mac job cards: see buildPersistableHomeChat).
 */
export function buildPersistableHomeChatMessages(
  messages: ChatMessage[],
  pendingAssistantText: Record<string, string>,
  activeAssistantId?: string | null
): HomeChatSyncMessage[] {
  return buildPersistableHomeChat(
    messages,
    pendingAssistantText,
    activeAssistantId
  ).messages;
}

/**
 * The snapshot to sync, plus the Mac jobs each saved reply started. The
 * server drops display parts it doesn't know, so those stay on this Mac
 * (mac-agent-job.ts), keyed by the reply's saved text.
 */
export function buildPersistableHomeChat(
  messages: ChatMessage[],
  pendingAssistantText: Record<string, string>,
  activeAssistantId?: string | null
): {
  messages: HomeChatSyncMessage[];
  macAgentJobAnchors: MacAgentJobAnchor[];
} {
  const entries = messages
    .map((message) => {
      if (
        message.role === "assistant" &&
        activeAssistantId &&
        message.id === activeAssistantId &&
        pendingAssistantText[message.id]
      ) {
        return {
          ...message,
          content: `${message.content}${pendingAssistantText[message.id]}`,
          isStreaming: false,
        };
      }
      return message;
    })
    .map((message) => {
      if (message.role !== "assistant" || !message.assistantParts?.length) {
        return message;
      }

      const hiddenTextChunkIds = getHiddenAssistantTextChunkIds(message);
      if (hiddenTextChunkIds.size === 0) {
        return message;
      }

      const visibleText = message.assistantParts
        .filter(
          (
            part
          ): part is Extract<
            NonNullable<ChatMessage["assistantParts"]>[number],
            { type: "text_chunk" }
          > => part.type === "text_chunk" && !hiddenTextChunkIds.has(part.id)
        )
        .map((part) => part.text)
        .join("");

      return {
        ...message,
        content: visibleText,
      };
    })
    .map((message) => {
      const content = message.content.trim();
      const confirmationReceipt =
        message.role === "assistant"
          ? getConfirmationReceiptMetadata(message)
          : undefined;
      const receiptDisplayParts: HomeChatAssistantConfirmationReceiptDisplayPart[] =
        confirmationReceipt
          ? [{ type: "assistant_confirmation_receipt", ...confirmationReceipt }]
          : [];
      const followUpDisplayParts: HomeChatFollowUpSuggestionsDisplayPart[] =
        message.role === "assistant" && message.followUpSuggestions?.length
          ? [
              {
                type: "follow_up_suggestions",
                suggestions: message.followUpSuggestions,
              },
            ]
          : [];
      const displayParts =
        message.role === "user"
          ? cloneDisplayParts(message.displayParts)
          : [
              ...(receiptDisplayParts.length > 0
                ? receiptDisplayParts
                : (buildPendingConfirmationDisplayParts(message) ?? [])),
              ...buildGeneratedArtifactDisplayParts(message),
              ...followUpDisplayParts,
            ];

      const persisted: HomeChatSyncMessage = {
        role: message.role,
        content,
        ...(displayParts?.length ? { displayParts } : {}),
      };
      return { source: message, persisted };
    })
    .filter(
      ({ persisted: message }) =>
        (message.role === "user" || message.role === "assistant") &&
        (message.content.length > 0 || Boolean(message.displayParts?.length))
    );

  return {
    messages: entries.map(({ persisted }) => persisted),
    macAgentJobAnchors: entries
      .filter(({ persisted }) => persisted.role === "assistant")
      .flatMap(({ source, persisted }, assistantIndex) => {
        const jobs = macAgentJobRefsOf(source.artifacts);
        return jobs.length
          ? [
              {
                assistantIndex,
                textKey: macAgentJobTextKey(persisted.content),
                jobs,
              },
            ]
          : [];
      }),
  };
}

export function buildLoadedHomeChatMessages(
  messages: HomeChatMessage[],
  macAgentJobAnchors: readonly MacAgentJobAnchor[] = []
): ChatMessage[] {
  const macAgentJobArtifacts = restoreMacAgentJobArtifacts(
    messages,
    macAgentJobAnchors
  );
  return messages.map((message, index) => {
    const displayParts = cloneDisplayParts(message.displayParts);
    const confirmationReceipt =
      message.role === "assistant"
        ? displayParts?.find(
            (part): part is HomeChatAssistantConfirmationReceiptDisplayPart =>
              part.type === "assistant_confirmation_receipt"
          )
        : undefined;
    const followUpSuggestions =
      message.role === "assistant"
        ? displayParts?.find(
            (part): part is HomeChatFollowUpSuggestionsDisplayPart =>
              part.type === "follow_up_suggestions"
          )?.suggestions
        : undefined;
    const pendingArtifacts =
      message.role === "assistant"
        ? (displayParts
            ?.filter(
              (part): part is HomeChatAssistantConfirmationDisplayPart =>
                part.type === "assistant_confirmation"
            )
            .map(restorePendingConfirmationArtifact)
            .filter((artifact): artifact is Artifact => Boolean(artifact)) ??
          [])
        : [];
    const generatedArtifacts =
      message.role === "assistant"
        ? (displayParts
            ?.filter(
              (part): part is HomeChatGeneratedArtifactDisplayPart =>
                part.type === "generated_artifact"
            )
            .map(restoreGeneratedArtifact)
            .filter((artifact): artifact is Artifact => Boolean(artifact)) ??
          [])
        : [];
    const restoredArtifacts = [
      ...pendingArtifacts,
      ...generatedArtifacts,
      ...(macAgentJobArtifacts.get(index) ?? []),
    ];
    const hasLossyPendingApproval =
      message.role === "assistant" &&
      Boolean(
        displayParts?.some(
          (part) =>
            part.type === "assistant_confirmation" &&
            part.artifactType !== "company_brain_preview"
        )
      );
    const content = hasLossyPendingApproval
      ? [message.content.trim(), t(RESTORED_APPROVAL_REGENERATION_MESSAGE)]
          .filter(Boolean)
          .join("\n\n")
      : message.content;

    return {
      id: `${message.role}-${message.id}`,
      role: message.role,
      content,
      ...(confirmationReceipt
        ? {
            confirmationReceipt: {
              pendingId: confirmationReceipt.pendingId,
              state: confirmationReceipt.state,
              retryable: confirmationReceipt.retryable,
            },
          }
        : {}),
      ...(displayParts?.length ? { displayParts } : {}),
      ...(restoredArtifacts.length ? { artifacts: restoredArtifacts } : {}),
      ...(followUpSuggestions?.length ? { followUpSuggestions } : {}),
      timestamp: new Date(message.createdAt).getTime(),
    };
  });
}
