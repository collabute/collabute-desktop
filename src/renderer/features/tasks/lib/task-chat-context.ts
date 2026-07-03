import type { TaskProviderType } from "@shared/types";
import type {
  BulkTaskPreviewArtifactData,
  ChatMessage,
  TaskPreviewArtifactData,
} from "@renderer/features/chat/components/types";

const TASK_ENTITY_PATTERN =
  /\b(task|tasks|todo|todos|issue|issues|ticket|tickets|backlog|linear|jira)\b/i;
const TASK_MUTATION_PATTERN =
  /\b(create|add|make|open|draft|prepare|update|modify|change|assign|reassign|mark|close|complete|done|finish|move|status|priority|prioritize|due)\b/i;
const SHORT_TASK_FOLLOW_UP_PATTERN =
  /^(?:yes|yeah|yep|ok(?:ay)?|sure|go ahead|do it|continue|proceed|first(?: one)?|second(?: one)?|third(?: one)?|option \d+|number \d+|do \d+|all of them|them|this one|that one)$/i;
const TASK_IDENTIFIER_PATTERN = /\b[A-Z][A-Z0-9]+-\d+\b/g;
const RECENT_MESSAGE_LIMIT = 8;
const MAX_PENDING_PREVIEWS = 3;
const MAX_TASK_IDENTIFIERS = 6;

type PendingTaskPreviewSummary = {
  pendingId: string;
  action: string;
  label: string;
};

interface TaskOperationContextOptions {
  query: string;
  providerType: TaskProviderType | null | undefined;
  messages: ChatMessage[];
}

function extractTaskIdentifiers(value: string): string[] {
  return Array.from(
    value.matchAll(TASK_IDENTIFIER_PATTERN),
    (match) => match[0]
  );
}

function isPendingConfirmationState(state?: string): boolean {
  return !state || state === "pending" || state === "executing";
}

function isTaskPreviewData(
  data: unknown
): data is TaskPreviewArtifactData | BulkTaskPreviewArtifactData {
  if (!data || typeof data !== "object") return false;
  const candidate = data as { type?: unknown };
  return (
    candidate.type === "task_preview" || candidate.type === "bulk_task_preview"
  );
}

function getRecentMessages(messages: ChatMessage[]): ChatMessage[] {
  return messages.slice(-RECENT_MESSAGE_LIMIT);
}

function getPendingTaskPreviewSummaries(
  messages: ChatMessage[]
): PendingTaskPreviewSummary[] {
  const previews: PendingTaskPreviewSummary[] = [];

  for (const message of [...messages].reverse()) {
    for (const artifact of [...(message.artifacts ?? [])].reverse()) {
      if (artifact.status !== "complete" || !isTaskPreviewData(artifact.data)) {
        continue;
      }

      const data = artifact.data;
      if (
        !data.pendingId ||
        !data.requiresConfirmation ||
        !isPendingConfirmationState(data.confirmationState)
      ) {
        continue;
      }

      if (data.type === "task_preview") {
        const label =
          data.taskIdentifier || data.task?.title?.trim() || "task preview";
        previews.push({
          pendingId: data.pendingId,
          action: data.action,
          label,
        });
      } else {
        previews.push({
          pendingId: data.pendingId,
          action: `bulk_${data.action}`,
          label: `${data.count} task${data.count === 1 ? "" : "s"}`,
        });
      }

      if (previews.length >= MAX_PENDING_PREVIEWS) {
        return previews;
      }
    }
  }

  return previews;
}

function getLatestPendingActionDomain(
  messages: ChatMessage[]
): "task" | "other" | null {
  for (const message of [...messages].reverse()) {
    for (const artifact of [...(message.artifacts ?? [])].reverse()) {
      if (artifact.status !== "complete" || !artifact.data) continue;

      const data = artifact.data as {
        type?: string;
        pendingId?: string;
        requiresConfirmation?: boolean;
        confirmationState?: string;
      };
      if (
        !data.pendingId ||
        !data.requiresConfirmation ||
        !isPendingConfirmationState(data.confirmationState)
      ) {
        continue;
      }

      if (data.type === "task_preview" || data.type === "bulk_task_preview") {
        return "task";
      }

      return "other";
    }
  }

  return null;
}

function hasRecentTaskContext(messages: ChatMessage[]): boolean {
  return getRecentMessages(messages).some((message) => {
    if (extractTaskIdentifiers(message.content).length > 0) {
      return true;
    }

    if (
      TASK_ENTITY_PATTERN.test(message.content) &&
      TASK_MUTATION_PATTERN.test(message.content)
    ) {
      return true;
    }

    return (message.artifacts ?? []).some(
      (artifact) =>
        artifact.status === "complete" && isTaskPreviewData(artifact.data)
    );
  });
}

function getRecentTaskIdentifiers(messages: ChatMessage[]): string[] {
  const identifiers = new Set<string>();

  for (const message of [...getRecentMessages(messages)].reverse()) {
    for (const identifier of extractTaskIdentifiers(message.content)) {
      identifiers.add(identifier);
      if (identifiers.size >= MAX_TASK_IDENTIFIERS) {
        return [...identifiers];
      }
    }

    for (const artifact of [...(message.artifacts ?? [])].reverse()) {
      if (artifact.status !== "complete" || !isTaskPreviewData(artifact.data)) {
        continue;
      }

      const data = artifact.data;
      if (data.type === "task_preview" && data.taskIdentifier) {
        identifiers.add(data.taskIdentifier);
      }

      if (data.type === "bulk_task_preview") {
        for (const task of data.tasks) {
          if ("taskIdentifier" in task && task.taskIdentifier) {
            identifiers.add(task.taskIdentifier);
            if (identifiers.size >= MAX_TASK_IDENTIFIERS) {
              return [...identifiers];
            }
          }
        }
      }

      if (identifiers.size >= MAX_TASK_IDENTIFIERS) {
        return [...identifiers];
      }
    }
  }

  return [...identifiers];
}

export function shouldAttachTaskOperationContext({
  query,
  providerType,
  messages,
}: TaskOperationContextOptions): boolean {
  if (!providerType) return false;

  const trimmed = query.trim();
  if (!trimmed) return false;

  const latestPendingDomain = getLatestPendingActionDomain(messages);
  const recentTaskContext = hasRecentTaskContext(messages);
  const mentionsTaskIdentifier = extractTaskIdentifiers(trimmed).length > 0;
  const mentionsTaskEntity = TASK_ENTITY_PATTERN.test(trimmed);
  const mentionsTaskMutation = TASK_MUTATION_PATTERN.test(trimmed);

  if (mentionsTaskEntity && mentionsTaskMutation) {
    return true;
  }

  if (mentionsTaskMutation && recentTaskContext) {
    return true;
  }

  if (mentionsTaskIdentifier && (mentionsTaskMutation || recentTaskContext)) {
    return true;
  }

  if (SHORT_TASK_FOLLOW_UP_PATTERN.test(trimmed)) {
    if (latestPendingDomain === "other") {
      return false;
    }

    return (
      getPendingTaskPreviewSummaries(messages).length > 0 || recentTaskContext
    );
  }

  return false;
}

export function buildTaskOperationContext({
  providerType,
  messages,
}: {
  providerType: TaskProviderType;
  messages: ChatMessage[];
}): string {
  const pendingPreviews = getPendingTaskPreviewSummaries(messages);
  const recentTaskIdentifiers = getRecentTaskIdentifiers(messages);

  return [
    "[task_operation_context]",
    `Active task provider for this conversation: ${providerType}.`,
    "Task create, update, assign, and status-change requests should stay on task mutation tools in this conversation.",
    "If the user wants to mark tasks done, close tasks, or change task status, prepare a task update first instead of saying task updates are unavailable.",
    "Only call confirmAction with the exact pendingId returned by a task preview artifact in this conversation. Never invent, paraphrase, or reuse an expired pendingId.",
    pendingPreviews.length > 0
      ? "Recent pending task previews:"
      : "No active pending task preview is available right now. If the user confirms or says to proceed, prepare a fresh task action first.",
    ...pendingPreviews.map(
      (preview) =>
        `- pendingId=${preview.pendingId} | action=${preview.action} | target=${preview.label}`
    ),
    recentTaskIdentifiers.length > 0
      ? `Recent task identifiers mentioned in this conversation: ${recentTaskIdentifiers.join(", ")}.`
      : "",
    "If a previous task confirmation expired or failed, prepare a fresh task action instead of claiming the task cannot be updated.",
    "[/task_operation_context]",
  ]
    .filter(Boolean)
    .join("\n");
}
