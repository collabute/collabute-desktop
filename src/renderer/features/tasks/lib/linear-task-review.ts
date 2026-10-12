import type { LinearTeamMember, NormalizedTaskStatus } from "@shared/types";
import type {
  BulkRetryRequest,
  BulkTaskExecutionResult,
  BulkTaskPreviewArtifactData,
  BulkTaskPreviewRow,
} from "@renderer/features/chat/components/types";
import { getIntlLocale, t } from "@renderer/lib/i18n";

export const LINEAR_PRIORITY_OPTIONS = [
  "NONE",
  "LOW",
  "MEDIUM",
  "HIGH",
  "URGENT",
] as const;

export const LINEAR_STATUS_OPTIONS: NormalizedTaskStatus[] = [
  "BACKLOG",
  "TODO",
  "IN_PROGRESS",
  "IN_REVIEW",
  "DONE",
  "CANCELLED",
];

const FIELD_LABELS: Record<string, string> = {
  title: t("Title"),
  description: t("Description"),
  priority: t("Priority"),
  dueDate: t("Due date"),
  assigneeEmail: t("Assignee"),
  assigneeName: t("Assignee"),
  assigneeExternalId: t("Assignee"),
  assigneeId: t("Assignee"),
  status: t("Status"),
};

function normalizeComparableValue(value: unknown): unknown {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  if (typeof value === "string") {
    return value.trim();
  }

  return value;
}

export function formatLinearDate(value?: string | null): string | null {
  if (!value) return null;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toLocaleDateString(getIntlLocale(), {
    month: "short",
    day: "numeric",
    year:
      date.getFullYear() !== new Date().getFullYear() ? "numeric" : undefined,
  });
}

export function toDateInputValue(value?: string | null): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed.includes("T") ? trimmed.slice(0, 10) : trimmed;
}

export function toDueDateTimestamp(value?: string | null): string | undefined {
  const nextValue = value?.trim();
  return nextValue ? `${nextValue}T12:00:00.000Z` : undefined;
}

export function getTaskFieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field;
}

export function getChangedFieldKeys(
  currentValues?: Record<string, unknown>,
  proposedChanges?: Record<string, unknown>
): string[] {
  if (!proposedChanges) {
    return [];
  }

  return Object.keys(proposedChanges).filter((key) => {
    const nextValue = normalizeComparableValue(proposedChanges[key]);
    const currentValue = normalizeComparableValue(currentValues?.[key]);
    return nextValue !== currentValue;
  });
}

export function getChangedFieldLabels(
  currentValues?: Record<string, unknown>,
  proposedChanges?: Record<string, unknown>
): string[] {
  return getChangedFieldKeys(currentValues, proposedChanges).map(
    getTaskFieldLabel
  );
}

export function getMemberValue(member: LinearTeamMember): string {
  return member.externalId ?? member.id;
}

export function getMemberByValue(
  members: LinearTeamMember[],
  value?: string | null
): LinearTeamMember | null {
  if (!value) return null;
  return members.find((member) => getMemberValue(member) === value) ?? null;
}

export function getTaskErrorCode(
  payload?: Record<string, unknown> | null
): string | undefined {
  if (!payload) return undefined;

  const candidate =
    typeof payload.errorCode === "string"
      ? payload.errorCode
      : typeof payload.code === "string"
        ? payload.code
        : typeof payload.reason === "string"
          ? payload.reason
          : undefined;

  return candidate?.trim() || undefined;
}

export async function verifyLinearTaskWriteReady(): Promise<string | null> {
  try {
    const linearStatus = await window.collabute.linear.getStatus();
    if (!linearStatus.connected) {
      return t(
        "Linear is not connected. Reconnect Linear in Settings > Connectors."
      );
    }
    if (!linearStatus.teamId) {
      return t(
        "No default Linear team is selected. Choose a default team in Settings > Connectors, then try again."
      );
    }
  } catch (error) {
    console.warn("[LinearTaskReview] Failed to verify Linear status:", error);
  }

  return null;
}

export function getBulkRowWarnings(row: BulkTaskPreviewRow): string[] {
  return row.warnings?.filter(Boolean) ?? [];
}

export function buildBulkRetryRequest(
  data: Pick<BulkTaskPreviewArtifactData, "action" | "pendingId"> & {
    tasks: BulkTaskPreviewRow[];
  },
  results: BulkTaskExecutionResult[]
): BulkRetryRequest | null {
  const failed = results
    .map((result, index) => ({ result, index }))
    .filter(({ result }) => !result.success)
    .map(({ result, index }) => {
      const fallbackTask = data.tasks[index];
      const fallbackTaskIdentifier =
        fallbackTask?.mode === "update"
          ? fallbackTask.taskIdentifier
          : undefined;
      return {
        index,
        taskIdentifier: result.taskIdentifier ?? fallbackTaskIdentifier,
        title: result.title ?? fallbackTask?.title,
        error: result.error,
        code: result.code,
      };
    });

  if (failed.length === 0) {
    return null;
  }

  const retryTasks = failed
    .map((entry) => data.tasks[entry.index])
    .filter((task): task is BulkTaskPreviewRow => Boolean(task));

  if (retryTasks.length === 0) {
    return null;
  }

  return {
    action: data.action,
    pendingId: data.pendingId,
    tasks: retryTasks,
    failed,
  };
}

export function serializeBulkRetryPrompt(payload: BulkRetryRequest): string {
  const actionLabel =
    payload.action === "update" ? "prepared task updates" : "prepared tasks";

  return [
    `Retry these ${actionLabel} using the exact structured payload below.`,
    "Do not regenerate from titles.",
    "```json",
    JSON.stringify(payload, null, 2),
    "```",
  ].join("\n\n");
}
