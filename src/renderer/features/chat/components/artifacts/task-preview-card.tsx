import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  ArrowRight01Icon,
  Cancel01Icon,
  CheckmarkCircle01Icon,
} from "@hugeicons/core-free-icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { LinearTeamMember, NormalizedTaskStatus } from "@shared/types";
import type { TaskPreviewArtifactData, ConnectPromptArtifactData } from "@renderer/features/chat/components/types";
import { cn } from "@renderer/lib/utils";
import {
  getChangedFieldLabels,
  getMemberByValue,
  getMemberValue,
  getTaskErrorCode,
  LINEAR_PRIORITY_OPTIONS,
  LINEAR_STATUS_OPTIONS,
  toDateInputValue,
  toDueDateTimestamp,
  verifyLinearTaskWriteReady,
} from "@renderer/features/tasks/lib/linear-task-review";
import { parseTaskError } from "@renderer/features/tasks/lib/task-error-parse";
import { TaskExecutionProgress } from "./task-execution-progress";
import { TaskSuccessCard } from "./task-success-card";
import { TaskErrorCard } from "./task-error-card";
import { TaskCancelledCard } from "./task-cancelled-card";
import {
  AssigneeChip,
  DescriptionChip,
  DueDateChip,
  LinearMetaChip,
  LinearReviewCard,
  LinearReviewHeader,
  PriorityChip,
  StatusChip,
  WarningChip,
} from "./linear-review-primitives";
import { Button } from "@renderer/components/ui/button";
import { Input } from "@renderer/components/ui/input";
import { DatePicker } from "@renderer/components/ui/date-picker";
import { LinearAssigneePicker } from "@renderer/features/tasks/components/linear-assignee-picker";
import { Textarea } from "@renderer/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";

function formatDiffValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "Not set";
  if (typeof value === "string") {
    if (value.includes("T")) {
      const parsed = new Date(value);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          year: "numeric",
        });
      }
    }
    return value;
  }
  return String(value);
}

function getInitialAssigneeValue(
  data: TaskPreviewArtifactData,
  teamMembers: LinearTeamMember[]
): string | null {
  const candidates = [
    typeof data.proposedChanges?.assigneeExternalId === "string"
      ? data.proposedChanges.assigneeExternalId
      : null,
    typeof data.currentValues?.assigneeExternalId === "string"
      ? data.currentValues.assigneeExternalId
      : null,
    data.proposedAssignee?.email ?? null,
    data.task?.assigneeEmail ?? null,
  ].filter(Boolean) as string[];

  for (const candidate of candidates) {
    const memberById = getMemberByValue(teamMembers, candidate);
    if (memberById) {
      return getMemberValue(memberById);
    }

    const memberByEmail =
      teamMembers.find((member) => member.email === candidate) ?? null;
    if (memberByEmail) {
      return getMemberValue(memberByEmail);
    }
  }

  return null;
}

function getFallbackAssigneeLabel(data: TaskPreviewArtifactData): string | undefined {
  const candidate =
    data.proposedAssignee?.name ??
    data.proposedAssignee?.email ??
    data.task?.assigneeName ??
    data.task?.assigneeEmail ??
    (typeof data.currentValues?.assigneeName === "string"
      ? data.currentValues.assigneeName
      : undefined) ??
    (typeof data.currentValues?.assigneeEmail === "string"
      ? data.currentValues.assigneeEmail
      : undefined);

  return candidate?.trim() || undefined;
}

interface TaskPreviewCardProps {
  data: TaskPreviewArtifactData;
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
}

const EMPTY_TEAM_MEMBERS: LinearTeamMember[] = [];

export function TaskPreviewCard({
  data,
  teamMembers = EMPTY_TEAM_MEMBERS,
  autoSubmitNonce = 0,
  autoCancelNonce = 0,
  embeddedInTray = false,
  onStateChange,
  onConfirm,
  onConnectIntegration,
}: TaskPreviewCardProps) {
  const [localError, setLocalError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const autoSubmitHandledRef = useRef(0);
  const autoCancelHandledRef = useRef(0);
  const [editTitle, setEditTitle] = useState(data.task?.title ?? "");
  const [editDescription, setEditDescription] = useState(
    data.task?.description ??
      (typeof data.proposedChanges?.description === "string"
        ? data.proposedChanges.description
        : typeof data.currentValues?.description === "string"
          ? data.currentValues.description
          : "")
  );
  const [editPriority, setEditPriority] = useState(
    (typeof data.proposedChanges?.priority === "string"
      ? data.proposedChanges.priority
      : typeof data.currentValues?.priority === "string"
        ? data.currentValues.priority
        : data.task?.priority) ?? "MEDIUM"
  );
  const [editStatus, setEditStatus] = useState<NormalizedTaskStatus>(
    ((typeof data.proposedChanges?.status === "string"
      ? data.proposedChanges.status
      : typeof data.currentValues?.status === "string"
        ? data.currentValues.status
        : "TODO") as NormalizedTaskStatus) ?? "TODO"
  );
  const [editAssigneeValue, setEditAssigneeValue] = useState<string | null>(
    getInitialAssigneeValue(data, teamMembers)
  );
  const [editDueDate, setEditDueDate] = useState(
    toDateInputValue(
      (typeof data.proposedChanges?.dueDate === "string"
        ? data.proposedChanges.dueDate
        : data.task?.dueDate ??
          (typeof data.currentValues?.dueDate === "string"
            ? data.currentValues.dueDate
            : undefined)) ?? ""
    )
  );

  const state = data.confirmationState ?? "pending";
  const result = data.confirmationResult ?? null;
  const errorCode = getTaskErrorCode(result);
  const error =
    (typeof data.confirmationError === "string"
      ? data.confirmationError
      : null) ?? localError;
  const parsedError = error ? parseTaskError(error, errorCode) : null;
  const initialAssigneeFallbackLabel = getFallbackAssigneeLabel(data);
  const selectedAssignee = getMemberByValue(teamMembers, editAssigneeValue);
  const changedFields = useMemo(
    () =>
      data.action === "create"
        ? []
        : data.action === "assign"
          ? ["Assignee"]
          : getChangedFieldLabels(data.currentValues, data.proposedChanges),
    [data.action, data.currentValues, data.proposedChanges]
  );

  useEffect(() => {
    onStateChange?.(state);
  }, [onStateChange, state]);

  useEffect(() => {
    autoSubmitHandledRef.current = 0;
    autoCancelHandledRef.current = 0;
    setLocalError(null);
    setExpanded(false);
    setEditTitle(data.task?.title ?? (typeof data.proposedChanges?.title === "string" ? data.proposedChanges.title : typeof data.currentValues?.title === "string" ? data.currentValues.title : ""));
    setEditDescription(
      data.task?.description ??
        (typeof data.proposedChanges?.description === "string"
          ? data.proposedChanges.description
          : typeof data.currentValues?.description === "string"
            ? data.currentValues.description
            : "")
    );
    setEditPriority(
      (typeof data.proposedChanges?.priority === "string"
        ? data.proposedChanges.priority
        : typeof data.currentValues?.priority === "string"
          ? data.currentValues.priority
          : data.task?.priority) ?? "MEDIUM"
    );
    setEditStatus(
      ((typeof data.proposedChanges?.status === "string"
        ? data.proposedChanges.status
        : typeof data.currentValues?.status === "string"
          ? data.currentValues.status
          : "TODO") as NormalizedTaskStatus) ?? "TODO"
    );
    setEditAssigneeValue(getInitialAssigneeValue(data, teamMembers));
    setEditDueDate(
      toDateInputValue(
        (typeof data.proposedChanges?.dueDate === "string"
          ? data.proposedChanges.dueDate
          : data.task?.dueDate ??
            (typeof data.currentValues?.dueDate === "string"
              ? data.currentValues.dueDate
              : undefined)) ?? ""
      )
    );
  }, [data.pendingId, data.action]);

  const validationMessage =
    data.action === "create" && !editTitle.trim()
      ? "Task title is required."
      : undefined;

  const handleConfirm = async () => {
    setLocalError(null);

    if (validationMessage) {
      setExpanded(true);
      setLocalError(validationMessage);
      return;
    }

    if (data.action === "create") {
      const preflightError = await verifyLinearTaskWriteReady();
      if (preflightError) {
        setLocalError(preflightError);
        return;
      }
    }

    const selectedMember = getMemberByValue(teamMembers, editAssigneeValue);
    const modifications: Record<string, unknown> = {
      title: editTitle.trim() || undefined,
      description: editDescription.trim() || undefined,
      priority: editPriority,
      dueDate: toDueDateTimestamp(editDueDate),
      assigneeExternalId: selectedMember
        ? getMemberValue(selectedMember)
        : editAssigneeValue,
    };

    if (data.action === "update") {
      modifications.status = editStatus;
    }

    if (data.action === "assign") {
      delete modifications.title;
      delete modifications.description;
      delete modifications.priority;
      delete modifications.dueDate;
    }

    try {
      const response = await onConfirm(data.pendingId, true, modifications);
      if (!response.success) {
        setLocalError(response.error ?? "Failed to confirm task");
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

  if (state === "executing") {
    return (
      <TaskExecutionProgress
        message={
          data.action === "create"
            ? "Creating task in Linear..."
            : data.action === "update"
              ? "Updating task in Linear..."
              : "Assigning task in Linear..."
        }
      />
    );
  }

  if (state === "done" && result) {
    const task = result.task as
      | {
          key?: string;
          title?: string;
          url?: string;
          priority?: string;
          dueDate?: string;
          assignee?: string;
        }
      | undefined;

    return (
      <TaskSuccessCard
        action={data.action}
        task={
          task
            ? {
                key: task.key,
                title: task.title,
                url: task.url,
                priority: task.priority,
                dueDate: task.dueDate,
                assignee: task.assignee,
              }
            : undefined
        }
      />
    );
  }

  if (state === "cancelled") {
    return <TaskCancelledCard />;
  }

  const title =
    editTitle.trim() ||
    data.task?.title ||
    (typeof data.proposedChanges?.title === "string"
      ? data.proposedChanges.title
      : undefined) ||
    (typeof data.currentValues?.title === "string"
      ? data.currentValues.title
      : undefined) ||
    data.taskIdentifier ||
    "Untitled task";
  const subtitle =
    data.action === "create"
      ? "Create"
      : data.action === "assign"
        ? "Assignment"
        : "Update";

  const assigneeLabel =
    selectedAssignee?.displayName ??
    selectedAssignee?.name ??
    initialAssigneeFallbackLabel ??
    undefined;

  const diffRows =
    data.action === "update"
      ? changedFields.map((label) => {
          const key = Object.keys(data.proposedChanges ?? {}).find(
            (candidate) =>
              candidate === label ||
              candidate.toLowerCase() === label.toLowerCase().replaceAll(" ", "")
          );
          return {
            label,
            current: key ? data.currentValues?.[key] : undefined,
            next: key ? data.proposedChanges?.[key] : undefined,
          };
        })
      : [];

  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
      <LinearReviewCard>
        {!embeddedInTray ? (
          <LinearReviewHeader
            eyebrow={`Linear ${subtitle}`}
            title={
              data.action === "create"
                ? "Review task before creating"
                : data.action === "assign"
                  ? "Review assignment"
                  : "Review task changes"
            }
            description={
              data.action === "create"
                ? "Compact summary first, with the editable fields tucked below."
                : "Check the proposed changes and adjust the draft before approving."
            }
            trailing={<LinearMetaChip tone="accent">Linear</LinearMetaChip>}
          />
        ) : null}

        <div className="space-y-3 px-4 py-3.5">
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

          <button
            type="button"
            onClick={() => setExpanded((current) => !current)}
            className="group flex w-full items-start gap-3 rounded-2xl border border-border/70 bg-muted/15 px-3.5 py-3 text-left transition-colors hover:border-border hover:bg-muted/25"
          >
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
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {data.taskIdentifier ? (
                    <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground/80">
                      {data.taskIdentifier}
                    </p>
                  ) : null}
                  <p className="truncate text-sm font-semibold text-foreground">
                    {title}
                  </p>
                </div>
                <AssigneeChip
                  name={assigneeLabel}
                  email={selectedAssignee?.email}
                  avatarUrl={selectedAssignee?.avatarUrl}
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {changedFields.map((field) => (
                  <LinearMetaChip key={field} tone="accent">
                    {field}
                  </LinearMetaChip>
                ))}
                <PriorityChip priority={editPriority} />
                {data.action === "update" ? <StatusChip status={editStatus} /> : null}
                <DueDateChip dueDate={editDueDate} />
                <DescriptionChip hasDescription={Boolean(editDescription.trim())} />
                {validationMessage ? (
                  <WarningChip>{validationMessage}</WarningChip>
                ) : null}
              </div>
            </div>
          </button>

          {expanded ? (
            <div className="space-y-3 rounded-2xl border border-border/70 bg-background/40 p-3.5">
              {diffRows.length > 0 ? (
                <div className="space-y-2 rounded-[18px] border border-border/70 bg-muted/20 p-3">
                  <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground/80">
                    Current vs proposed
                  </p>
                  <div className="space-y-2">
                    {diffRows.map((row) => (
                      <div
                        key={row.label}
                        className="grid gap-2 rounded-xl border border-border/60 bg-background/80 px-3 py-2 text-xs sm:grid-cols-[120px_1fr_1fr]"
                      >
                        <span className="font-medium text-foreground/80">
                          {row.label}
                        </span>
                        <span className="text-muted-foreground">
                          {formatDiffValue(row.current)}
                        </span>
                        <span className="text-foreground">
                          {formatDiffValue(row.next)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {data.action !== "assign" ? (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Title
                  </label>
                  <Input
                    value={editTitle}
                    onChange={(event) => setEditTitle(event.target.value)}
                    placeholder="Task title"
                    className="h-10 rounded-xl border-border/70 bg-background/80"
                  />
                </div>
              ) : null}

              {data.action !== "assign" ? (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Description
                  </label>
                  <Textarea
                    value={editDescription}
                    onChange={(event) => setEditDescription(event.target.value)}
                    placeholder="Optional context for the task"
                    className="min-h-[104px] rounded-xl border-border/70 bg-background/80"
                  />
                </div>
              ) : null}

              <div
                className={cn(
                  "grid gap-3",
                  data.action === "assign" ? "sm:grid-cols-1" : "sm:grid-cols-2"
                )}
              >
                {data.action !== "assign" ? (
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-muted-foreground">
                      Priority
                    </label>
                    <Select value={editPriority} onValueChange={setEditPriority}>
                      <SelectTrigger className="h-10 rounded-xl border-border/70 bg-background/80">
                        <SelectValue placeholder="Select priority" />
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
                ) : null}

                {data.action === "update" ? (
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-muted-foreground">
                      Status
                    </label>
                    <Select
                      value={editStatus}
                      onValueChange={(value) =>
                        setEditStatus(value as NormalizedTaskStatus)
                      }
                    >
                      <SelectTrigger className="h-10 rounded-xl border-border/70 bg-background/80">
                        <SelectValue placeholder="Select status" />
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
                    value={editDueDate}
                    onChange={setEditDueDate}
                    onClear={() => setEditDueDate("")}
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
                      value={editAssigneeValue}
                      onValueChange={setEditAssigneeValue}
                      fallbackLabel={initialAssigneeFallbackLabel}
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {!embeddedInTray ? (
          <div className="flex items-center justify-between gap-3 border-t border-border/60 bg-background/70 px-4 py-3">
            <div className="text-[11px] text-muted-foreground">
              {data.action === "create"
                ? "Create only after the draft looks right."
                : "Edits here override the original proposed change."}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleCancel}
                disabled={state !== "pending"}
                className="rounded-full"
              >
                <HugeiconsIcon icon={Cancel01Icon} />
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleConfirm}
                disabled={state !== "pending" || Boolean(validationMessage)}
                className="rounded-full"
              >
                <HugeiconsIcon icon={CheckmarkCircle01Icon} />
                {data.action === "create"
                  ? "Create task"
                  : data.action === "assign"
                    ? "Approve assignment"
                    : "Approve changes"}
              </Button>
            </div>
          </div>
        ) : null}
      </LinearReviewCard>
    </motion.div>
  );
}
