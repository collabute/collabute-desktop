import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  ArrowRight01Icon,
  Cancel01Icon,
  CheckmarkCircle01Icon,
  Link01Icon,
  Refresh01Icon,
} from "@hugeicons/core-free-icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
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
import { TaskErrorCard } from "./task-error-card";
import { TaskCancelledCard } from "./task-cancelled-card";
import {
  AssigneeChip,
  LinearMetaChip,
  PriorityChip,
  StatusChip,
  WarningChip,
} from "./linear-review-primitives";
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
  const proposedChanges = row.mode === "update" ? row.proposedChanges : undefined;

  const candidate = [
    row.assigneeEmail,
    typeof proposedChanges?.assigneeEmail === "string"
      ? proposedChanges.assigneeEmail
      : undefined,
    typeof currentValues?.assigneeEmail === "string"
      ? currentValues.assigneeEmail
      : undefined,
  ].find((value) => typeof value === "string" && value.trim());

  return typeof candidate === "string" ? candidate.trim().toLowerCase() : undefined;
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
        : row.description ?? "",
    priority:
      row.mode === "update" && typeof row.proposedChanges?.priority === "string"
        ? row.proposedChanges.priority
        : row.priority ?? "MEDIUM",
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

function formatResultLabel(result: BulkTaskExecutionResult): string {
  return (
    result.taskIdentifier ??
    result.task?.key ??
    result.task?.title ??
    result.title ??
    "Task"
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
    priority:
      typeof source.priority === "string" ? source.priority : undefined,
    dueDate: typeof source.dueDate === "string" ? source.dueDate : undefined,
    assignee:
      typeof source.assignee === "string" ? source.assignee : undefined,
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
    title:
      typeof record.title === "string" ? record.title : previewRow?.title,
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
  autoSubmitNonce?: number;
  autoCancelNonce?: number;
  embeddedInTray?: boolean;
  onStateChange?: (
    state: "pending" | "executing" | "done" | "cancelled" | "failed"
  ) => void;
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
  autoSubmitNonce = 0,
  autoCancelNonce = 0,
  embeddedInTray = false,
  onStateChange,
  onConfirm,
  onConnectIntegration,
  onRetryFailed,
}: BulkTaskPreviewCardProps) {
  const [localError, setLocalError] = useState<string | null>(null);
  const [rows, setRows] = useState<EditableBulkRow[]>(
    data.tasks.map((row) => toEditableRow(row, teamMembers))
  );
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());
  const [batchActionsOpen, setBatchActionsOpen] = useState(false);
  const [toolbarAssigneeValue, setToolbarAssigneeValue] = useState<string | null>(
    null
  );
  const [toolbarPriority, setToolbarPriority] = useState<string>("MEDIUM");
  const [toolbarDueDate, setToolbarDueDate] = useState<string>("");
  const autoSubmitHandledRef = useRef(0);
  const autoCancelHandledRef = useRef(0);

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
    onStateChange?.(state);
  }, [onStateChange, state]);

  useEffect(() => {
    autoSubmitHandledRef.current = 0;
    autoCancelHandledRef.current = 0;
    setRows(data.tasks.map((row) => toEditableRow(row, teamMembers)));
    setExpandedRows(new Set());
    setLocalError(null);
  }, [data.pendingId, data.action]);

  const rowIssues = useMemo(
    () =>
      rows.map((row) => {
        const issues: string[] = [];
        if (!row.title.trim()) {
          issues.push("Title is required");
        }
        if (row.mode === "update" && !row.taskIdentifier) {
          issues.push("Task reference is missing");
        }
        return issues;
      }),
    [rows]
  );

  const invalidRowCount = rowIssues.filter((issues) => issues.length > 0).length;
  const unassignedCount = rows.filter((row) => !row.assigneeValue).length;
  const missingDueDateCount = rows.filter((row) => !row.dueDate).length;
  const warningCount = rows.reduce(
    (total, row, index) => total + row.warnings.length + (rowIssues[index]?.length ?? 0),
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
                selectedMember?.displayName ?? selectedMember?.name ?? undefined,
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
      setLocalError("Resolve the highlighted rows before continuing.");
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

    if (data.action === "create") {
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
        setLocalError(response.error ?? "Failed to confirm tasks");
      }
    } catch (nextError) {
      setLocalError(
        nextError instanceof Error ? nextError.message : "Unknown error"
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
          : "Failed to cancel task action"
      );
    }
  };

  const handleConfirmRef = useRef(handleConfirm);
  handleConfirmRef.current = handleConfirm;

  const handleCancelRef = useRef(handleCancel);
  handleCancelRef.current = handleCancel;

  useEffect(() => {
    if (
      !autoSubmitNonce ||
      state !== "pending" ||
      autoSubmitHandledRef.current === autoSubmitNonce
    ) {
      return;
    }
    autoSubmitHandledRef.current = autoSubmitNonce;
    void handleConfirmRef.current();
  }, [autoSubmitNonce, state]);

  useEffect(() => {
    if (
      !autoCancelNonce ||
      state !== "pending" ||
      autoCancelHandledRef.current === autoCancelNonce
    ) {
      return;
    }
    autoCancelHandledRef.current = autoCancelNonce;
    void handleCancelRef.current();
  }, [autoCancelNonce, state]);

  if (data.error) {
    const parsed = parseTaskError(data.error);
    return (
      <TaskErrorCard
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
        kind="not_connected"
        onConnectLinear={
          onConnectIntegration
            ? () =>
                onConnectIntegration("linear", {
                  type: "connect_prompt",
                  notConnected: true,
                  integrationType: "linear",
                  integrationName: "Linear",
                  message:
                    "I can help with that, but Linear isn't connected yet. Connect it and I'll continue.",
                })
            : undefined
        }
      />
    );
  }

  if (state === "cancelled") {
    return <TaskCancelledCard />;
  }

  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
      <div className="space-y-3">
        <div className="space-y-3">
          {parsedError ? (
            <TaskErrorCard
              kind={parsedError.kind}
              message={parsedError.message}
              taskIdentifier={parsedError.taskIdentifier}
              userEmail={parsedError.userEmail}
              onConnectLinear={
                onConnectIntegration
                  ? () =>
                      onConnectIntegration("linear", {
                        type: "connect_prompt",
                        notConnected: true,
                        integrationType: "linear",
                        integrationName: "Linear",
                        message:
                          "I can help with that, but Linear isn't connected yet. Connect it and I'll continue.",
                      })
                  : undefined
              }
            />
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs text-muted-foreground">
              {state === "done"
                ? failedCount > 0
                  ? `${successCount} completed, ${failedCount} still need attention.`
                  : `${successCount} task${successCount === 1 ? "" : "s"} completed successfully.`
                : `${data.count} task${data.count === 1 ? "" : "s"} ready to review.`}
            </p>
            {state === "pending" ? (
              <>
                <LinearMetaChip tone={invalidRowCount > 0 ? "warning" : "neutral"}>
                  {invalidRowCount > 0
                    ? `${invalidRowCount} invalid`
                    : "All rows ready"}
                </LinearMetaChip>
                <LinearMetaChip tone={unassignedCount > 0 ? "warning" : "neutral"}>
                  {unassignedCount} unassigned
                </LinearMetaChip>
                <LinearMetaChip tone={missingDueDateCount > 0 ? "neutral" : "success"}>
                  {missingDueDateCount} without due date
                </LinearMetaChip>
                {warningCount > 0 ? (
                  <WarningChip>{warningCount} warnings</WarningChip>
                ) : null}
              </>
            ) : null}
            {state === "executing" ? (
              <LinearMetaChip tone="accent">
                {successCount > 0
                  ? `${successCount}/${rows.length} done…`
                  : "Working…"}
              </LinearMetaChip>
            ) : null}
            {state === "done" && failedCount > 0 ? (
              <LinearMetaChip tone="warning">Partial failure</LinearMetaChip>
            ) : null}
          </div>

          {state === "pending" ? (
            <div className="rounded-2xl border border-border/70 bg-muted/15">
              <button
                type="button"
                onClick={() => setBatchActionsOpen((open) => !open)}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left"
              >
                <HugeiconsIcon
                  icon={ArrowRight01Icon}
                  size={12}
                  className={cn(
                    "text-muted-foreground transition-transform",
                    batchActionsOpen ? "rotate-90" : "rotate-0"
                  )}
                />
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground/80">
                  Batch actions
                </p>
              </button>
              {batchActionsOpen ? (
              <div className="grid gap-3 px-3 pb-3 lg:grid-cols-3">
                <div className="rounded-[18px] border border-border/70 bg-background/70 p-2.5">
                  <p className="mb-2 text-[11px] font-medium text-muted-foreground">
                    Set assignee for unassigned rows
                  </p>
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1 rounded-xl border border-border/70 bg-background/80">
                      <LinearAssigneePicker
                        members={teamMembers}
                        value={toolbarAssigneeValue}
                        onValueChange={setToolbarAssigneeValue}
                        size="toolbar"
                        fallbackLabel="Select assignee"
                      />
                    </div>
                    <Button
                      variant="outline"
                      size="xs"
                      className="rounded-full"
                      disabled={!toolbarAssigneeValue}
                      onClick={applyToolbarAssignee}
                    >
                      Apply
                    </Button>
                  </div>
                </div>

                <div className="rounded-[18px] border border-border/70 bg-background/70 p-2.5">
                  <p className="mb-2 text-[11px] font-medium text-muted-foreground">
                    Set priority for all rows
                  </p>
                  <div className="flex items-center gap-2">
                    <Select value={toolbarPriority} onValueChange={setToolbarPriority}>
                      <SelectTrigger className="h-9 flex-1 rounded-xl border-border/70 bg-background/80">
                        <SelectValue placeholder="Priority" />
                      </SelectTrigger>
                      <SelectContent>
                        {LINEAR_PRIORITY_OPTIONS.map((priority) => (
                          <SelectItem key={priority} value={priority}>
                            {priority}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      variant="outline"
                      size="xs"
                      className="rounded-full"
                      onClick={applyToolbarPriority}
                    >
                      Apply
                    </Button>
                  </div>
                </div>

                <div className="rounded-[18px] border border-border/70 bg-background/70 p-2.5">
                  <p className="mb-2 text-[11px] font-medium text-muted-foreground">
                    Set or clear due dates
                  </p>
                  <div className="flex items-center gap-2">
                    <DatePicker
                      value={toolbarDueDate}
                      onChange={setToolbarDueDate}
                      onClear={() => setToolbarDueDate("")}
                      className="h-9 flex-1 rounded-xl border-border/70 bg-background/80 text-sm"
                    />
                    <Button
                      variant="outline"
                      size="xs"
                      className="rounded-full"
                      disabled={!toolbarDueDate}
                      onClick={applyToolbarDueDate}
                    >
                      Set
                    </Button>
                    <Button
                      variant="ghost"
                      size="xs"
                      className="rounded-full"
                      onClick={clearToolbarDueDate}
                    >
                      Clear
                    </Button>
                  </div>
                </div>
              </div>
              ) : null}
            </div>
          ) : null}

          <div className="max-h-[440px] space-y-2 overflow-y-auto pr-1">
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
              const canExpand = !isSuccessRow;
              const expanded = expandedRows.has(index) && canExpand;

              const assigneeDisplayName =
                selectedAssignee?.displayName ??
                selectedAssignee?.name ??
                row.assigneeFallbackLabel;

              const taskUrl = executionResult?.task?.url;
              const taskKey =
                executionResult?.task?.key ?? executionResult?.taskIdentifier;

              if (isSuccessRow) {
                return (
                  <div
                    key={row.taskIdentifier ?? `${row.title}-${index}`}
                    className="flex items-center gap-3 rounded-2xl border border-border/70 bg-background/55 px-3.5 py-2.5"
                  >
                    <HugeiconsIcon
                      icon={CheckmarkCircle01Icon}
                      size={16}
                      className="shrink-0 text-emerald-400"
                    />
                    <p className="min-w-0 flex-1 truncate text-sm text-foreground">
                      {row.title || "Untitled task"}
                    </p>
                    {assigneeDisplayName ? (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {assigneeDisplayName}
                      </span>
                    ) : null}
                    {taskKey && taskUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          window.collabute.shell.openExternal(taskUrl)
                        }
                        className="flex shrink-0 items-center gap-1 text-xs font-medium text-accent hover:underline"
                      >
                        {taskKey}
                        <HugeiconsIcon icon={Link01Icon} size={12} />
                      </button>
                    ) : taskKey ? (
                      <span className="shrink-0 text-xs font-medium text-muted-foreground">
                        {taskKey}
                      </span>
                    ) : null}
                  </div>
                );
              }

              const rowStatusTone =
                state === "executing"
                  ? "accent"
                  : isFailedRow
                    ? "warning"
                    : rowErrors.length > 0
                      ? "warning"
                      : "neutral";
              const rowStatusLabel =
                state === "executing"
                  ? "Processing"
                  : isFailedRow
                    ? "Failed"
                    : rowErrors.length > 0
                      ? "Needs fixes"
                      : row.mode === "update"
                        ? "Ready to update"
                        : "Ready to create";

              return (
                <div
                  key={row.taskIdentifier ?? `${row.title}-${index}`}
                  className="rounded-2xl border border-border/70 bg-background/55"
                >
                  <button
                    type="button"
                    onClick={() => canExpand && toggleRow(index)}
                    className={cn(
                      "flex w-full items-start gap-3 px-3.5 py-3 text-left",
                      !canExpand && "cursor-default"
                    )}
                  >
                    {canExpand ? (
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border/60 bg-background/70 text-muted-foreground">
                        <HugeiconsIcon
                          icon={ArrowRight01Icon}
                          size={14}
                          className={cn(
                            "transition-transform",
                            expanded ? "rotate-90" : "rotate-0"
                          )}
                        />
                      </span>
                    ) : null}

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground/80">
                            {row.taskIdentifier
                              ? `${row.taskIdentifier} • ${index + 1}`
                              : `Draft ${index + 1}`}
                          </p>
                          <p className="truncate text-sm font-semibold text-foreground">
                            {row.title || "Untitled task"}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <LinearMetaChip tone={rowStatusTone}>
                            {rowStatusLabel}
                          </LinearMetaChip>
                          <AssigneeChip
                            name={assigneeDisplayName}
                            email={selectedAssignee?.email}
                            avatarUrl={
                              selectedAssignee?.avatarUrl ??
                              row.assigneeFallbackAvatarUrl
                            }
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {changedFields.map((field) => (
                          <LinearMetaChip key={field} tone="accent">
                            {field}
                          </LinearMetaChip>
                        ))}
                        <PriorityChip priority={row.priority} />
                        {row.mode === "update" ? <StatusChip status={row.status} /> : null}
                        {row.warnings.map((warning) => (
                          <WarningChip key={warning}>{warning}</WarningChip>
                        ))}
                        {rowErrors.map((issue) => (
                          <WarningChip key={issue}>{issue}</WarningChip>
                        ))}
                      </div>
                    </div>
                  </button>

                  {expanded ? (
                    <div className="space-y-3 border-t border-border/60 px-3.5 py-3">
                      {executionResult && !executionResult.success ? (
                        <div className="rounded-2xl border border-amber-500/25 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200">
                          <p className="font-medium text-amber-100">
                            {formatResultLabel(executionResult)}
                          </p>
                          <p className="mt-1">
                            {executionResult.error ?? "This row failed to execute."}
                          </p>
                        </div>
                      ) : null}

                      {row.mode === "update" && row.currentValues ? (
                        <div className="space-y-2 rounded-[18px] border border-border/70 bg-muted/20 p-3">
                          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground/80">
                            Current values
                          </p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {Object.entries(row.currentValues).map(([key, value]) => (
                              <div
                                key={key}
                                className="rounded-xl border border-border/60 bg-background/80 px-3 py-2 text-xs"
                              >
                                <p className="font-medium text-foreground/80">
                                  {getTaskFieldLabel(key)}
                                </p>
                                <p className="mt-1 text-muted-foreground">
                                  {String(value ?? "Not set")}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      <div className="space-y-1.5">
                        <label className="text-[11px] font-medium text-muted-foreground">
                          Title
                        </label>
                        <Input
                          value={row.title}
                          onChange={(event) =>
                            updateRow(index, "title", event.target.value)
                          }
                          placeholder="Task title"
                          disabled={state !== "pending"}
                          className="h-10 rounded-xl border-border/70 bg-background/80"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[11px] font-medium text-muted-foreground">
                          Description
                        </label>
                        <Textarea
                          value={row.description}
                          onChange={(event) =>
                            updateRow(index, "description", event.target.value)
                          }
                          placeholder="Optional context"
                          disabled={state !== "pending"}
                          className="min-h-[104px] rounded-xl border-border/70 bg-background/80"
                        />
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-medium text-muted-foreground">
                            Priority
                          </label>
                          <Select
                            value={row.priority}
                            onValueChange={(value) =>
                              updateRow(index, "priority", value)
                            }
                            disabled={state !== "pending"}
                          >
                            <SelectTrigger className="h-10 rounded-xl border-border/70 bg-background/80">
                              <SelectValue placeholder="Priority" />
                            </SelectTrigger>
                            <SelectContent>
                              {LINEAR_PRIORITY_OPTIONS.map((priority) => (
                                <SelectItem key={priority} value={priority}>
                                  {priority}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        {row.mode === "update" ? (
                          <div className="space-y-1.5">
                            <label className="text-[11px] font-medium text-muted-foreground">
                              Status
                            </label>
                            <Select
                              value={row.status}
                              onValueChange={(value) =>
                                updateRow(
                                  index,
                                  "status",
                                  value as NormalizedTaskStatus
                                )
                              }
                              disabled={state !== "pending"}
                            >
                              <SelectTrigger className="h-10 rounded-xl border-border/70 bg-background/80">
                                <SelectValue placeholder="Status" />
                              </SelectTrigger>
                              <SelectContent>
                                {LINEAR_STATUS_OPTIONS.map((status) => (
                                  <SelectItem key={status} value={status}>
                                    {status.replaceAll("_", " ")}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        ) : null}

                        <div className="space-y-1.5">
                          <label className="text-[11px] font-medium text-muted-foreground">
                            Due date
                          </label>
                          <DatePicker
                            value={row.dueDate}
                            onChange={(value) => updateRow(index, "dueDate", value)}
                            onClear={() => updateRow(index, "dueDate", "")}
                            disabled={state !== "pending"}
                            className="h-10 rounded-xl border-border/70 bg-background/80 text-sm"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[11px] font-medium text-muted-foreground">
                            Assignee
                          </label>
                          <div className="rounded-xl border border-border/70 bg-background/80">
                            <LinearAssigneePicker
                              members={teamMembers}
                              value={row.assigneeValue}
                              onValueChange={(value) => updateRowAssignee(index, value)}
                              fallbackLabel={row.assigneeFallbackLabel}
                              fallbackAvatarUrl={row.assigneeFallbackAvatarUrl}
                              disabled={state !== "pending"}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {!embeddedInTray && (state === "done" && failedCount === 0 ? null : (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-background/55 px-3.5 py-2.5">
            <div className="text-[11px] text-muted-foreground">
              {state === "done" && failedCount > 0
                ? "Retry only the failed rows. Their reviewed payload is preserved."
                : invalidRowCount > 0
                  ? `${invalidRowCount} row${invalidRowCount === 1 ? "" : "s"} still need fixes.`
                  : data.action === "update"
                    ? "Approve to apply all queued task updates."
                    : "Approve to create every row as shown."}
            </div>

            <div className="flex items-center gap-2">
              {state === "done" && retryPayload && onRetryFailed ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={() => onRetryFailed(retryPayload)}
                >
                  <HugeiconsIcon icon={Refresh01Icon} />
                  Retry failed
                </Button>
              ) : null}

              {state === "pending" ? (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    onClick={handleCancel}
                  >
                    <HugeiconsIcon icon={Cancel01Icon} />
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    className="rounded-full"
                    disabled={invalidRowCount > 0}
                    onClick={handleConfirm}
                  >
                    <HugeiconsIcon icon={CheckmarkCircle01Icon} />
                    {data.action === "update" ? "Approve updates" : "Create all"}
                  </Button>
                </>
              ) : null}
            </div>
          </div>
        ))}

        {embeddedInTray && state === "done" && failedCount > 0 && retryPayload && onRetryFailed ? (
          <div className="flex justify-end">
            <Button
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => onRetryFailed(retryPayload)}
            >
              <HugeiconsIcon icon={Refresh01Icon} />
              Retry failed
            </Button>
          </div>
        ) : null}
      </div>
    </motion.div>
  );
}
