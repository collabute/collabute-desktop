import { t } from "@renderer/lib/i18n";
import {
  AlertCircleIcon,
  CheckListIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LinearTeamMember, NormalizedTaskStatus } from "@shared/types";
import type {
  BulkRetryRequest,
  BulkTaskExecutionResult,
  BulkTaskPreviewArtifactData,
  BulkTaskPreviewRow,
  ConnectPromptArtifactData,
} from "@renderer/features/chat/components/types";
import { cn } from "@renderer/lib/utils";
import {
  buildBulkRetryRequest,
  getChangedFieldLabels,
  getMemberByValue,
  getMemberValue,
  getTaskErrorCode,
  getTaskFieldLabel,
  LINEAR_PRIORITY_OPTIONS,
  LINEAR_STATUS_OPTIONS,
  toDateInputValue,
  toDueDateTimestamp,
  verifyLinearTaskWriteReady,
} from "@renderer/features/tasks/lib/linear-task-review";
import { parseTaskError } from "@renderer/features/tasks/lib/task-error-parse";
import { getTaskActionProvider } from "@renderer/features/tasks/lib/task-provider-display";
import { TaskErrorCard } from "./task-error-card";
import { TaskCancelledCard } from "./task-cancelled-card";
import {
  ActionCardHeader,
  ActionOutcomeLine,
  type ActionHeaderInfo,
} from "./action-card-states";
import { useConfirmationHotkeys } from "./use-confirmation-hotkeys";
import {
  ChatCard,
  ChatCardBody,
  ChatCardDisclosure,
  ChatCardFooter,
  ChatCardLink,
  ChatCardNotice,
  ChatCardRows,
  ChatCardTitle,
  ChatField,
  ConfirmHotkeyHint,
  PropChip,
  PropList,
  StatusPill,
  chatInputClass,
  chatTextareaClass,
  type ChatCardState,
} from "@renderer/features/chat/components/chat-card";
import { humanizeEnum } from "@renderer/features/chat/lib/humanize-enum";
import { Button } from "@renderer/components/ui/button";
import { DatePicker } from "@renderer/components/ui/date-picker";
import { Input } from "@renderer/components/ui/input";
import { LinearAssigneePicker } from "@renderer/features/tasks/components/linear-assignee-picker";
import { Textarea } from "@renderer/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";

interface EditableBulkRow {
  mode: "create" | "update";
  taskIdentifier?: string;
  title: string;
  description: string;
  priority: string;
  status: NormalizedTaskStatus;
  dueDate: string;
  assigneeValue: string | null;
  initialAssigneeValue: string | null;
  assigneeEmail?: string;
  assigneeFallbackLabel?: string;
  assigneeFallbackAvatarUrl?: string | null;
  warnings: string[];
  currentValues?: Record<string, unknown>;
  proposedChanges?: Record<string, unknown>;
}

const EMPTY_TEAM_MEMBERS: LinearTeamMember[] = [];

function getInitialAssigneeEmail(row: BulkTaskPreviewRow): string | undefined {
  const currentValues = row.mode === "update" ? row.currentValues : undefined;
  const proposedChanges =
    row.mode === "update" ? row.proposedChanges : undefined;

  const candidate = [
    row.assigneeEmail,
    typeof proposedChanges?.assigneeEmail === "string"
      ? proposedChanges.assigneeEmail
      : undefined,
    typeof currentValues?.assigneeEmail === "string"
      ? currentValues.assigneeEmail
      : undefined,
  ].find((value) => typeof value === "string" && value.trim());

  return typeof candidate === "string"
    ? candidate.trim().toLowerCase()
    : undefined;
}

function resolveInitialAssignee(
  row: BulkTaskPreviewRow,
  teamMembers: LinearTeamMember[]
): {
  value: string | null;
  fallbackLabel?: string;
  fallbackAvatarUrl?: string | null;
} {
  const currentValues = row.mode === "update" ? row.currentValues : undefined;
  const assigneeCandidates = [
    row.assigneeExternalId,
    row.assigneeEmail,
    typeof currentValues?.assigneeExternalId === "string"
      ? currentValues.assigneeExternalId
      : undefined,
    typeof currentValues?.assigneeEmail === "string"
      ? currentValues.assigneeEmail
      : undefined,
  ].filter(Boolean) as string[];

  for (const candidate of assigneeCandidates) {
    const memberById = getMemberByValue(teamMembers, candidate);
    if (memberById) {
      return {
        value: getMemberValue(memberById),
        fallbackLabel: memberById.displayName ?? memberById.name,
        fallbackAvatarUrl: memberById.avatarUrl,
      };
    }

    const memberByEmail =
      teamMembers.find((member) => member.email === candidate) ?? null;
    if (memberByEmail) {
      return {
        value: getMemberValue(memberByEmail),
        fallbackLabel: memberByEmail.displayName ?? memberByEmail.name,
        fallbackAvatarUrl: memberByEmail.avatarUrl,
      };
    }
  }

  return {
    value: null,
    fallbackLabel: row.assigneeName ?? row.assigneeEmail ?? undefined,
    fallbackAvatarUrl: row.assigneeAvatarUrl ?? null,
  };
}

function toEditableRow(
  row: BulkTaskPreviewRow,
  teamMembers: LinearTeamMember[]
): EditableBulkRow {
  const assignee = resolveInitialAssignee(row, teamMembers);
  const rowStatus = row.mode === "update" ? row.status : undefined;

  return {
    mode: row.mode === "update" ? "update" : "create",
    taskIdentifier: row.mode === "update" ? row.taskIdentifier : undefined,
    title:
      row.mode === "update" && typeof row.proposedChanges?.title === "string"
        ? row.proposedChanges.title
        : row.title,
    description:
      row.mode === "update" &&
      typeof row.proposedChanges?.description === "string"
        ? row.proposedChanges.description
        : (row.description ?? ""),
    priority:
      row.mode === "update" && typeof row.proposedChanges?.priority === "string"
        ? row.proposedChanges.priority
        : (row.priority ?? "MEDIUM"),
    status:
      row.mode === "update" && typeof row.proposedChanges?.status === "string"
        ? (row.proposedChanges.status as NormalizedTaskStatus)
        : typeof rowStatus === "string"
          ? (rowStatus as NormalizedTaskStatus)
          : "TODO",
    dueDate: toDateInputValue(
      row.mode === "update" && typeof row.proposedChanges?.dueDate === "string"
        ? row.proposedChanges.dueDate
        : row.dueDate
    ),
    assigneeValue: assignee.value,
    initialAssigneeValue: assignee.value,
    assigneeEmail: getInitialAssigneeEmail(row),
    assigneeFallbackLabel: assignee.fallbackLabel,
    assigneeFallbackAvatarUrl: assignee.fallbackAvatarUrl,
    warnings: row.warnings?.filter(Boolean) ?? [],
    currentValues: row.mode === "update" ? row.currentValues : undefined,
    proposedChanges: row.mode === "update" ? row.proposedChanges : undefined,
  };
}

function bulkVerb(
  action: string,
  count: number,
  noun: "issue" | "task"
): string {
  if (action === "update") {
    if (noun === "issue")
      return count === 1
        ? t("Update 1 issue")
        : t("Update {count} issues", { count });
    return count === 1
      ? t("Update 1 task")
      : t("Update {count} tasks", { count });
  }
  if (noun === "issue")
    return count === 1
      ? t("Create 1 issue")
      : t("Create {count} issues", { count });
  return count === 1
    ? t("Create 1 task")
    : t("Create {count} tasks", { count });
}

function formatResultLabel(result: BulkTaskExecutionResult): string {
  return (
    result.taskIdentifier ??
    result.task?.key ??
    result.task?.title ??
    result.title ??
    t("Task")
  );
}

function toExecutionTask(
  entry: Record<string, unknown>
): BulkTaskExecutionResult["task"] | undefined {
  const nestedTask =
    entry.task && typeof entry.task === "object" && !Array.isArray(entry.task)
      ? (entry.task as Record<string, unknown>)
      : null;

  const source = nestedTask ?? entry;
  const task = {
    key: typeof source.key === "string" ? source.key : undefined,
    title: typeof source.title === "string" ? source.title : undefined,
    url: typeof source.url === "string" ? source.url : undefined,
    priority: typeof source.priority === "string" ? source.priority : undefined,
    dueDate: typeof source.dueDate === "string" ? source.dueDate : undefined,
    assignee: typeof source.assignee === "string" ? source.assignee : undefined,
    status: typeof source.status === "string" ? source.status : undefined,
  };

  return Object.values(task).some(Boolean) ? task : undefined;
}

function normalizeExecutionEntry(
  entry: unknown,
  index: number,
  previewRow?: BulkTaskPreviewRow
): BulkTaskExecutionResult {
  const record =
    entry && typeof entry === "object" && !Array.isArray(entry)
      ? (entry as Record<string, unknown>)
      : {};
  const explicitSuccess =
    typeof record.success === "boolean" ? record.success : undefined;
  const error = typeof record.error === "string" ? record.error : undefined;

  return {
    success: explicitSuccess ?? !error,
    index: typeof record.index === "number" ? record.index : index,
    taskIdentifier:
      typeof record.taskIdentifier === "string"
        ? record.taskIdentifier
        : previewRow?.mode === "update"
          ? previewRow.taskIdentifier
          : undefined,
    task: toExecutionTask(record),
    title: typeof record.title === "string" ? record.title : previewRow?.title,
    error,
    code: typeof record.code === "string" ? record.code : undefined,
    appliedChanges: Array.isArray(record.appliedChanges)
      ? record.appliedChanges.filter(
          (value): value is string => typeof value === "string"
        )
      : undefined,
  };
}

function normalizeExecutionResults(
  result: Record<string, unknown> | null,
  previewRows: BulkTaskPreviewRow[]
): BulkTaskExecutionResult[] {
  if (!result) {
    return [];
  }

  const rawTasks = Array.isArray(result.tasks) ? result.tasks : [];
  if (rawTasks.length > 0) {
    return rawTasks.map((entry, index) =>
      normalizeExecutionEntry(entry, index, previewRows[index])
    );
  }

  const rawCreated = Array.isArray(result.created) ? result.created : [];
  const rawFailed = Array.isArray(result.failed) ? result.failed : [];
  if (rawCreated.length === 0 && rawFailed.length === 0) {
    return [];
  }

  const failedByIndex = new Map<number, Record<string, unknown>>();
  for (const entry of rawFailed) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;
    if (typeof record.index === "number") {
      failedByIndex.set(record.index, record);
    }
  }

  let createdCursor = 0;
  return previewRows.map((previewRow, index) => {
    const failedEntry = failedByIndex.get(index);
    if (failedEntry) {
      return normalizeExecutionEntry(
        {
          ...failedEntry,
          success: false,
          title:
            typeof failedEntry.title === "string"
              ? failedEntry.title
              : previewRow.title,
        },
        index,
        previewRow
      );
    }

    const createdEntry = rawCreated[createdCursor];
    createdCursor += 1;
    return normalizeExecutionEntry(
      createdEntry ?? { success: true, title: previewRow.title },
      index,
      previewRow
    );
  });
}

function toPreviewRow(row: EditableBulkRow): BulkTaskPreviewRow {
  if (row.mode === "update") {
    return {
      mode: "update",
      taskIdentifier: row.taskIdentifier ?? "Unknown",
      title: row.title,
      description: row.description || undefined,
      priority: row.priority,
      assigneeEmail: row.assigneeEmail,
      assigneeName: row.assigneeFallbackLabel,
      assigneeExternalId: row.assigneeValue ?? undefined,
      assigneeAvatarUrl: row.assigneeFallbackAvatarUrl ?? undefined,
      dueDate: toDueDateTimestamp(row.dueDate),
      warnings: row.warnings,
      status: row.status,
      currentValues: row.currentValues,
      proposedChanges: {
        title: row.title,
        description: row.description || undefined,
        priority: row.priority,
        status: row.status,
        dueDate: toDueDateTimestamp(row.dueDate),
        assigneeExternalId: row.assigneeValue ?? undefined,
      },
    };
  }

  return {
    mode: "create",
    title: row.title,
    description: row.description || undefined,
    priority: row.priority,
    assigneeEmail: row.assigneeEmail,
    assigneeName: row.assigneeFallbackLabel,
    assigneeExternalId: row.assigneeValue ?? undefined,
    assigneeAvatarUrl: row.assigneeFallbackAvatarUrl ?? undefined,
    dueDate: toDueDateTimestamp(row.dueDate),
    warnings: row.warnings,
  };
}

interface BulkTaskPreviewCardProps {
  data: BulkTaskPreviewArtifactData;
  teamMembers?: LinearTeamMember[];
  onConfirm: (
    pendingId: string,
    confirmed: boolean,
    modifications?: Record<string, unknown>
  ) => Promise<{
    success: boolean;
    result?: Record<string, unknown>;
    error?: string;
  }>;
  onConnectIntegration?: (
    integrationType: string,
    data?: ConnectPromptArtifactData,
    options?: { projectId?: string }
  ) => Promise<void> | void;
  onRetryFailed?: (payload: BulkRetryRequest) => void;
}

export function BulkTaskPreviewCard({
  data,
  teamMembers = EMPTY_TEAM_MEMBERS,
  onConfirm,
  onConnectIntegration,
  onRetryFailed,
}: BulkTaskPreviewCardProps) {
  const taskProvider = getTaskActionProvider(data.providerType);
  const [localError, setLocalError] = useState<string | null>(null);
  const [rows, setRows] = useState<EditableBulkRow[]>(
    data.tasks.map((row) => toEditableRow(row, teamMembers))
  );
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());
  const [batchActionsOpen, setBatchActionsOpen] = useState(false);
  const [toolbarAssigneeValue, setToolbarAssigneeValue] = useState<
    string | null
  >(null);
  const [toolbarPriority, setToolbarPriority] = useState<string>("MEDIUM");
  const [toolbarDueDate, setToolbarDueDate] = useState<string>("");

  const state = data.confirmationState ?? "pending";
  const result = data.confirmationResult ?? null;
  const errorCode = getTaskErrorCode(result);
  const error =
    (typeof data.confirmationError === "string"
      ? data.confirmationError
      : null) ?? localError;
  const parsedError = error ? parseTaskError(error, errorCode) : null;

  const executionResults = useMemo(() => {
    return normalizeExecutionResults(result, data.tasks);
  }, [data.tasks, result]);

  const successCount = useMemo(() => {
    if (typeof result?.succeeded === "number") return result.succeeded;
    if (typeof result?.created === "number") return result.created;
    if (Array.isArray(result?.created)) return result.created.length;
    return executionResults.filter((entry) => entry.success).length;
  }, [executionResults, result]);

  const failedCount = useMemo(() => {
    if (typeof result?.failed === "number") return result.failed;
    if (Array.isArray(result?.failed)) return result.failed.length;
    return executionResults.filter((entry) => !entry.success).length;
  }, [executionResults, result]);

  const retryPayload = useMemo(
    () =>
      state === "done"
        ? buildBulkRetryRequest(
            {
              action: data.action,
              pendingId: data.pendingId,
              tasks: rows.map((row) => toPreviewRow(row)),
            },
            executionResults
          )
        : null,
    [data.action, data.pendingId, executionResults, rows, state]
  );

  useEffect(() => {
    setRows(data.tasks.map((row) => toEditableRow(row, teamMembers)));
    setExpandedRows(new Set());
    setLocalError(null);
  }, [data.pendingId, data.action]);

  const rowIssues = useMemo(
    () =>
      rows.map((row) => {
        const issues: string[] = [];
        if (!row.title.trim()) {
          issues.push(t("Title is required"));
        }
        if (row.mode === "update" && !row.taskIdentifier) {
          issues.push(t("Task reference is missing"));
        }
        return issues;
      }),
    [rows]
  );

  const invalidRowCount = rowIssues.filter(
    (issues) => issues.length > 0
  ).length;
  const unassignedCount = rows.filter((row) => !row.assigneeValue).length;
  const missingDueDateCount = rows.filter((row) => !row.dueDate).length;
  const warningCount = rows.reduce(
    (total, row, index) =>
      total + row.warnings.length + (rowIssues[index]?.length ?? 0),
    0
  );

  const toggleRow = (index: number) => {
    setExpandedRows((current) => {
      const next = new Set(current);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const updateRow = <K extends keyof EditableBulkRow>(
    index: number,
    key: K,
    value: EditableBulkRow[K]
  ) => {
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, [key]: value } : row
      )
    );
  };

  const updateRowAssignee = (index: number, value: string | null) => {
    setRows((current) =>
      current.map((row, rowIndex) => {
        if (rowIndex !== index) return row;

        const selectedMember = getMemberByValue(teamMembers, value);

        return {
          ...row,
          assigneeValue: value,
          assigneeEmail:
            selectedMember?.email?.trim().toLowerCase() ??
            (value === null ? undefined : row.assigneeEmail),
          assigneeFallbackLabel:
            selectedMember?.displayName ?? selectedMember?.name ?? undefined,
          assigneeFallbackAvatarUrl: selectedMember?.avatarUrl ?? null,
        };
      })
    );
  };

  const applyToolbarAssignee = () => {
    if (!toolbarAssigneeValue) return;
    const selectedMember = getMemberByValue(teamMembers, toolbarAssigneeValue);
    setRows((current) =>
      current.map((row) =>
        row.assigneeValue
          ? row
          : {
              ...row,
              assigneeValue: toolbarAssigneeValue,
              assigneeEmail: selectedMember?.email?.trim().toLowerCase(),
              assigneeFallbackLabel:
                selectedMember?.displayName ??
                selectedMember?.name ??
                undefined,
              assigneeFallbackAvatarUrl: selectedMember?.avatarUrl ?? null,
            }
      )
    );
  };

  const applyToolbarPriority = () => {
    setRows((current) =>
      current.map((row) => ({ ...row, priority: toolbarPriority }))
    );
  };

  const applyToolbarDueDate = () => {
    if (!toolbarDueDate) return;
    setRows((current) =>
      current.map((row) => ({ ...row, dueDate: toolbarDueDate }))
    );
  };

  const clearToolbarDueDate = () => {
    setRows((current) => current.map((row) => ({ ...row, dueDate: "" })));
  };

  const handleConfirm = async () => {
    setLocalError(null);

    if (invalidRowCount > 0) {
      setLocalError(t("Resolve the highlighted rows before continuing."));
      setExpandedRows(
        new Set(
          rowIssues
            .map((issues, index) => ({ index, issues }))
            .filter(({ issues }) => issues.length > 0)
            .map(({ index }) => index)
        )
      );
      return;
    }

    if (data.action === "create" && taskProvider.isLinear) {
      const preflightError = await verifyLinearTaskWriteReady();
      if (preflightError) {
        setLocalError(preflightError);
        return;
      }
    }

    const modifications = {
      tasks: rows.map((row) => {
        const selectedMember = getMemberByValue(teamMembers, row.assigneeValue);
        const assigneePatch = selectedMember
          ? {
              assigneeExternalId: getMemberValue(selectedMember),
              assigneeEmail: selectedMember.email.trim().toLowerCase(),
            }
          : row.assigneeValue === row.initialAssigneeValue
            ? row.assigneeEmail
              ? { assigneeEmail: row.assigneeEmail }
              : row.assigneeValue
                ? { assigneeExternalId: row.assigneeValue }
                : {}
            : row.assigneeValue === null
              ? { assigneeExternalId: null, assigneeEmail: null }
              : { assigneeExternalId: row.assigneeValue };

        return {
          taskIdentifier: row.taskIdentifier,
          title: row.title.trim(),
          description: row.description.trim() || undefined,
          priority: row.priority,
          status: row.mode === "update" ? row.status : undefined,
          dueDate: toDueDateTimestamp(row.dueDate),
          ...assigneePatch,
        };
      }),
    };

    try {
      const response = await onConfirm(data.pendingId, true, modifications);
      if (!response.success) {
        setLocalError(response.error ?? t("Failed to confirm tasks"));
      }
    } catch (nextError) {
      setLocalError(
        nextError instanceof Error ? nextError.message : t("Unknown error")
      );
    }
  };

  const handleCancel = async () => {
    try {
      await onConfirm(data.pendingId, false);
    } catch (nextError) {
      setLocalError(
        nextError instanceof Error
          ? nextError.message
          : t("Failed to cancel task action")
      );
    }
  };

  const handleConfirmRef = useRef(handleConfirm);
  handleConfirmRef.current = handleConfirm;

  const handleCancelRef = useRef(handleCancel);
  handleCancelRef.current = handleCancel;

  const hotkeysActive = useConfirmationHotkeys(
    state === "pending" &&
      invalidRowCount === 0 &&
      !data.error &&
      !data.notConnected,
    () => void handleConfirmRef.current(),
    () => void handleCancelRef.current()
  );

  const header: ActionHeaderInfo = {
    provider: taskProvider.logo,
    icon: CheckListIcon,
    verb: bulkVerb(data.action, data.count, taskProvider.noun),
    target: taskProvider.name ?? undefined,
  };
  const connectLinear = onConnectIntegration
    ? () =>
        onConnectIntegration("linear", {
          type: "connect_prompt",
          notConnected: true,
          integrationType: "linear",
          integrationName: "Linear",
          message: t(
            "I can help with that, but Linear isn't connected yet. Connect it and I'll continue."
          ),
        })
    : undefined;

  if (data.error) {
    const parsed = parseTaskError(data.error);
    return (
      <TaskErrorCard
        header={header}
        kind={parsed.kind}
        message={parsed.message}
        taskIdentifier={parsed.taskIdentifier}
        userEmail={parsed.userEmail}
      />
    );
  }

  if (data.notConnected) {
    return (
      <TaskErrorCard
        header={header}
        kind="not_connected"
        onConnectLinear={connectLinear}
      />
    );
  }

  if (state === "cancelled") {
    return <TaskCancelledCard header={header} />;
  }

  const isPending = state === "pending";
  const total = rows.length;
  const cardState: ChatCardState =
    state === "executing" ? "running" : state === "done" ? "done" : "pending";

  return (
    <ChatCard
      id={`agent-action-${data.pendingId}`}
      data-pending-action={isPending ? "true" : undefined}
      state={cardState}
    >
      <ActionCardHeader
        header={header}
        status={
          state === "executing" ? (
            <StatusPill tone="running">{t("Working")}</StatusPill>
          ) : state === "done" ? (
            failedCount > 0 ? (
              <StatusPill tone="warning">
                {t("{current} of {total} done", {
                  current: successCount,
                  total,
                })}
              </StatusPill>
            ) : (
              <StatusPill tone="success">{t("Done")}</StatusPill>
            )
          ) : (
            <StatusPill tone="pending">{t("Needs approval")}</StatusPill>
          )
        }
      />
      <ChatCardBody>
        <ChatCardTitle>
          {state === "done"
            ? failedCount > 0
              ? t("{completed} completed, {failed} still need attention", {
                  completed: successCount,
                  failed: failedCount,
                })
              : successCount === 1
                ? t("1 task completed")
                : t("{count} tasks completed", { count: successCount })
            : data.count === 1
              ? t("1 task ready to review")
              : t("{count} tasks ready to review", { count: data.count })}
        </ChatCardTitle>

        {isPending ? (
          <PropList>
            {invalidRowCount > 0 ? (
              <PropChip tone="warning">
                {t("{count} need fixes", { count: invalidRowCount })}
              </PropChip>
            ) : null}
            {unassignedCount > 0 ? (
              <PropChip>
                {t("{count} unassigned", { count: unassignedCount })}
              </PropChip>
            ) : null}
            {missingDueDateCount > 0 ? (
              <PropChip>
                {t("{count} without due date", { count: missingDueDateCount })}
              </PropChip>
            ) : null}
            {warningCount > 0 ? (
              <PropChip tone="warning">
                {t("{count} warnings", { count: warningCount })}
              </PropChip>
            ) : null}
          </PropList>
        ) : null}

        {parsedError ? (
          <ChatCardNotice tone="danger" role="alert">
            {parsedError.message}
            {parsedError.kind === "not_connected" && connectLinear ? (
              <button
                type="button"
                onClick={connectLinear}
                className="ms-1.5 font-medium text-foreground underline underline-offset-2"
              >
                {t("Connect Linear")}
              </button>
            ) : null}
          </ChatCardNotice>
        ) : null}

        {isPending ? (
          <ChatCardDisclosure
            open={batchActionsOpen}
            onToggle={() => setBatchActionsOpen((open) => !open)}
          >
            {t("Apply to every row")}
          </ChatCardDisclosure>
        ) : null}
        {isPending && batchActionsOpen ? (
          <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
            <ChatField label={t("Assignee for unassigned rows")}>
              <div className="flex items-center gap-1.5">
                <div className="min-w-0 flex-1 rounded-lg border border-border bg-chat-inset">
                  <LinearAssigneePicker
                    members={teamMembers}
                    value={toolbarAssigneeValue}
                    onValueChange={setToolbarAssigneeValue}
                    size="toolbar"
                    fallbackLabel={t("Select assignee")}
                  />
                </div>
                <Button
                  variant="outline"
                  size="xs"
                  disabled={!toolbarAssigneeValue}
                  onClick={applyToolbarAssignee}
                >
                  {t("Apply")}
                </Button>
              </div>
            </ChatField>
            <ChatField label={t("Priority for all rows")}>
              <div className="flex items-center gap-1.5">
                <Select
                  value={toolbarPriority}
                  onValueChange={setToolbarPriority}
                >
                  <SelectTrigger className={cn(chatInputClass, "flex-1")}>
                    <SelectValue placeholder={t("Priority")} />
                  </SelectTrigger>
                  <SelectContent>
                    {LINEAR_PRIORITY_OPTIONS.map((priority) => (
                      <SelectItem key={priority} value={priority}>
                        {humanizeEnum(priority)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  size="xs"
                  onClick={applyToolbarPriority}
                >
                  {t("Apply")}
                </Button>
              </div>
            </ChatField>
            <ChatField label={t("Due date for all rows")}>
              <div className="flex items-center gap-1.5">
                <DatePicker
                  value={toolbarDueDate}
                  onChange={setToolbarDueDate}
                  onClear={() => setToolbarDueDate("")}
                  className={cn(chatInputClass, "flex-1")}
                />
                <Button
                  variant="outline"
                  size="xs"
                  disabled={!toolbarDueDate}
                  onClick={applyToolbarDueDate}
                >
                  {t("Set")}
                </Button>
                <Button variant="ghost" size="xs" onClick={clearToolbarDueDate}>
                  {t("Clear")}
                </Button>
              </div>
            </ChatField>
          </div>
        ) : null}

        <ChatCardRows className="mb-[-14px] max-h-[440px] overflow-y-auto">
          {rows.map((row, index) => {
            const selectedAssignee = getMemberByValue(
              teamMembers,
              row.assigneeValue
            );
            const rowErrors = rowIssues[index] ?? [];
            const changedFields =
              row.mode === "update"
                ? getChangedFieldLabels(row.currentValues, {
                    title: row.title,
                    description: row.description,
                    priority: row.priority,
                    status: row.status,
                    dueDate: toDueDateTimestamp(row.dueDate),
                    assigneeExternalId: row.assigneeValue,
                  })
                : [];
            const executionResult = executionResults[index];
            const isSuccessRow =
              state === "done" && executionResult?.success === true;
            const isFailedRow =
              state === "done" && executionResult && !executionResult.success;
            const canExpand = !isSuccessRow && state !== "executing";
            const expanded = expandedRows.has(index) && canExpand;
            const assigneeDisplayName =
              selectedAssignee?.displayName ??
              selectedAssignee?.name ??
              row.assigneeFallbackLabel;
            const taskUrl = executionResult?.task?.url;
            const taskKey =
              executionResult?.task?.key ?? executionResult?.taskIdentifier;
            const rowMeta = [
              assigneeDisplayName,
              row.priority && row.priority !== "MEDIUM"
                ? humanizeEnum(row.priority)
                : null,
              row.mode === "update" ? humanizeEnum(row.status) : null,
            ]
              .filter(Boolean)
              .join(" · ");

            return (
              <li
                key={row.taskIdentifier ?? `${row.title}-${index}`}
                className="border-b border-border last:border-b-0"
              >
                <div className="flex min-w-0 items-center gap-2.5 px-3.5 py-2 text-small leading-5">
                  {state === "done" ? (
                    <HugeiconsIcon
                      icon={isSuccessRow ? Tick02Icon : AlertCircleIcon}
                      aria-hidden="true"
                      className={cn(
                        "size-4 shrink-0",
                        isSuccessRow ? "text-success" : "text-destructive"
                      )}
                    />
                  ) : null}
                  {row.taskIdentifier ? (
                    <span className="shrink-0 font-mono text-xs text-chat-faint">
                      {row.taskIdentifier}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    disabled={!canExpand}
                    aria-expanded={canExpand ? expanded : undefined}
                    onClick={() => canExpand && toggleRow(index)}
                    className="min-w-0 flex-1 truncate text-start text-foreground outline-none hover:underline hover:decoration-chat-border-strong hover:underline-offset-2 focus-visible:underline disabled:no-underline"
                  >
                    <span dir="auto">{row.title || t("Untitled task")}</span>
                  </button>
                  {rowErrors.length > 0 || row.warnings.length > 0 ? (
                    <span className="shrink-0 text-xs text-warning">
                      {rowErrors[0] ?? row.warnings[0]}
                    </span>
                  ) : changedFields.length > 0 && !isSuccessRow ? (
                    <span className="hidden shrink-0 text-xs text-accent sm:block">
                      {changedFields.join(", ")}
                    </span>
                  ) : rowMeta ? (
                    <span className="hidden max-w-[40%] shrink-0 truncate text-xs text-chat-faint sm:block">
                      {rowMeta}
                    </span>
                  ) : null}
                  {isSuccessRow && taskKey ? (
                    taskUrl ? (
                      <ChatCardLink href={taskUrl}>{taskKey}</ChatCardLink>
                    ) : (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {taskKey}
                      </span>
                    )
                  ) : null}
                </div>

                {isFailedRow && executionResult ? (
                  <p className="px-3.5 pb-2 text-xs text-destructive">
                    {formatResultLabel(executionResult)}:{" "}
                    {executionResult.error ?? t("This row failed to execute.")}
                  </p>
                ) : null}

                {expanded ? (
                  <div className="border-t border-border bg-chat-inset px-3.5 py-3">
                    {row.mode === "update" && row.currentValues ? (
                      <dl className="mb-3 grid grid-cols-[minmax(4.5rem,auto)_1fr] gap-x-3 gap-y-1 text-small leading-5">
                        {Object.entries(row.currentValues).map(
                          ([key, value]) => (
                            <div key={key} className="contents">
                              <dt className="text-chat-faint">
                                {getTaskFieldLabel(key)}
                              </dt>
                              <dd className="min-w-0 truncate text-muted-foreground">
                                {value == null
                                  ? t("Not set")
                                  : humanizeEnum(String(value))}
                              </dd>
                            </div>
                          )
                        )}
                      </dl>
                    ) : null}
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <ChatField label={t("Title")} full>
                        <Input
                          value={row.title}
                          onChange={(event) =>
                            updateRow(index, "title", event.target.value)
                          }
                          placeholder={t("Task title")}
                          disabled={!isPending}
                          className={chatInputClass}
                        />
                      </ChatField>
                      <ChatField label={t("Description")} full>
                        <Textarea
                          value={row.description}
                          onChange={(event) =>
                            updateRow(index, "description", event.target.value)
                          }
                          placeholder={t("Optional context")}
                          disabled={!isPending}
                          className={chatTextareaClass}
                        />
                      </ChatField>
                      <ChatField label={t("Priority")}>
                        <Select
                          value={row.priority}
                          onValueChange={(value) =>
                            updateRow(index, "priority", value)
                          }
                          disabled={!isPending}
                        >
                          <SelectTrigger className={chatInputClass}>
                            <SelectValue placeholder={t("Priority")} />
                          </SelectTrigger>
                          <SelectContent>
                            {LINEAR_PRIORITY_OPTIONS.map((priority) => (
                              <SelectItem key={priority} value={priority}>
                                {humanizeEnum(priority)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </ChatField>
                      {row.mode === "update" ? (
                        <ChatField label={t("Status")}>
                          <Select
                            value={row.status}
                            onValueChange={(value) =>
                              updateRow(
                                index,
                                "status",
                                value as NormalizedTaskStatus
                              )
                            }
                            disabled={!isPending}
                          >
                            <SelectTrigger className={chatInputClass}>
                              <SelectValue placeholder={t("Status")} />
                            </SelectTrigger>
                            <SelectContent>
                              {LINEAR_STATUS_OPTIONS.map((status) => (
                                <SelectItem key={status} value={status}>
                                  {humanizeEnum(status)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </ChatField>
                      ) : null}
                      <ChatField label={t("Due date")}>
                        <DatePicker
                          value={row.dueDate}
                          onChange={(value) =>
                            updateRow(index, "dueDate", value)
                          }
                          onClear={() => updateRow(index, "dueDate", "")}
                          disabled={!isPending}
                          className={chatInputClass}
                        />
                      </ChatField>
                      <ChatField label={t("Assignee")}>
                        <div className="rounded-lg border border-border bg-card">
                          <LinearAssigneePicker
                            members={teamMembers}
                            value={row.assigneeValue}
                            onValueChange={(value) =>
                              updateRowAssignee(index, value)
                            }
                            fallbackLabel={row.assigneeFallbackLabel}
                            fallbackAvatarUrl={row.assigneeFallbackAvatarUrl}
                            disabled={!isPending}
                          />
                        </div>
                      </ChatField>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ChatCardRows>
      </ChatCardBody>

      {isPending ? (
        <ChatCardFooter
          hint={
            hotkeysActive ? (
              <ConfirmHotkeyHint
                approveLabel={
                  data.action === "update"
                    ? t("to approve")
                    : t("to create all")
                }
              />
            ) : invalidRowCount > 0 ? (
              <span className="text-xs text-warning">
                {invalidRowCount === 1
                  ? t("1 row still needs fixes")
                  : t("{count} rows still need fixes", {
                      count: invalidRowCount,
                    })}
              </span>
            ) : null
          }
        >
          <Button
            variant="ghost"
            size="sm"
            className="h-[30px] px-3 text-small text-muted-foreground"
            onClick={() => void handleCancel()}
          >
            {t("Cancel")}
          </Button>
          <Button
            size="sm"
            className="h-[30px] px-3 text-small"
            disabled={invalidRowCount > 0}
            onClick={() => void handleConfirm()}
          >
            {data.action === "update" ? t("Approve updates") : t("Create all")}
          </Button>
        </ChatCardFooter>
      ) : state === "executing" ? (
        <ChatCardFooter
          hint={
            <ActionOutcomeLine
              state="executing"
              message={
                successCount > 0
                  ? t("{current} of {total} done…", {
                      current: successCount,
                      total,
                    })
                  : t("Applying task changes…")
              }
            />
          }
        />
      ) : (
        <ChatCardFooter
          hint={
            <ActionOutcomeLine
              state={failedCount > 0 ? "failed" : "succeeded"}
              message={
                failedCount > 0
                  ? t(
                      "Retry only the failed rows. Their reviewed details are kept."
                    )
                  : successCount === 1
                    ? t("1 task done")
                    : t("{count} tasks done", { count: successCount })
              }
            />
          }
        >
          {failedCount > 0 && retryPayload && onRetryFailed ? (
            <Button
              variant="outline"
              size="sm"
              className="h-[30px] px-3 text-small"
              onClick={() => onRetryFailed(retryPayload)}
            >
              {t("Retry failed")}
            </Button>
          ) : null}
        </ChatCardFooter>
      )}
    </ChatCard>
  );
}
