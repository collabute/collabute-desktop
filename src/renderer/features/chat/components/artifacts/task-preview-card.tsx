import { getIntlLocale, t } from "@renderer/lib/i18n";
import { CheckListIcon } from "@hugeicons/core-free-icons";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LinearTeamMember, NormalizedTaskStatus } from "@shared/types";
import type {
  TaskPreviewArtifactData,
  ConnectPromptArtifactData,
} from "@renderer/features/chat/components/types";
import {
  getChangedFieldKeys,
  getMemberByValue,
  getTaskFieldLabel,
  getMemberValue,
  getTaskErrorCode,
  LINEAR_PRIORITY_OPTIONS,
  LINEAR_STATUS_OPTIONS,
  toDateInputValue,
  toDueDateTimestamp,
  verifyLinearTaskWriteReady,
} from "@renderer/features/tasks/lib/linear-task-review";
import { parseTaskError } from "@renderer/features/tasks/lib/task-error-parse";
import { getTaskActionProvider } from "@renderer/features/tasks/lib/task-provider-display";
import { TaskExecutionProgress } from "./task-execution-progress";
import { TaskSuccessCard } from "./task-success-card";
import { TaskErrorCard } from "./task-error-card";
import { TaskCancelledCard } from "./task-cancelled-card";
import { ApprovalCard } from "./approval-card";
import type { ActionHeaderInfo } from "./action-card-states";
import {
  ChatField,
  ChatFieldGrid,
  PropChip,
  PropList,
  chatInputClass,
  chatTextareaClass,
} from "@renderer/features/chat/components/chat-card";
import { humanizeEnum } from "@renderer/features/chat/lib/humanize-enum";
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

function executingMessage(
  action: string,
  provider: string | null | undefined
): string {
  if (provider) {
    if (action === "create")
      return t("Creating task in {provider}...", { provider });
    if (action === "update")
      return t("Updating task in {provider}...", { provider });
    return t("Assigning task in {provider}...", { provider });
  }
  if (action === "create") return t("Creating task...");
  if (action === "update") return t("Updating task...");
  return t("Assigning task...");
}

function formatDiffValue(value: unknown): string {
  if (value === null || value === undefined || value === "")
    return t("Not set");
  if (typeof value === "string") {
    if (value.includes("T")) {
      const parsed = new Date(value);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleDateString(getIntlLocale(), {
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

function getFallbackAssigneeLabel(
  data: TaskPreviewArtifactData
): string | undefined {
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
  onConfirm,
  onConnectIntegration,
}: TaskPreviewCardProps) {
  const taskProvider = getTaskActionProvider(data.providerType);
  const [localError, setLocalError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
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
        : (data.task?.dueDate ??
          (typeof data.currentValues?.dueDate === "string"
            ? data.currentValues.dueDate
            : undefined))) ?? ""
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
  // Field keys, not labels: labels are translated, keys index the values.
  const changedFieldKeys = useMemo(
    () =>
      data.action === "update"
        ? getChangedFieldKeys(data.currentValues, data.proposedChanges)
        : [],
    [data.action, data.currentValues, data.proposedChanges]
  );

  useEffect(() => {
    setLocalError(null);
    setExpanded(false);
    setEditTitle(
      data.task?.title ??
        (typeof data.proposedChanges?.title === "string"
          ? data.proposedChanges.title
          : typeof data.currentValues?.title === "string"
            ? data.currentValues.title
            : "")
    );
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
          : (data.task?.dueDate ??
            (typeof data.currentValues?.dueDate === "string"
              ? data.currentValues.dueDate
              : undefined))) ?? ""
      )
    );
  }, [data.pendingId, data.action]);

  const validationMessage =
    data.action === "create" && !editTitle.trim()
      ? t("Task title is required.")
      : undefined;

  const handleConfirm = async () => {
    setLocalError(null);

    if (validationMessage) {
      setExpanded(true);
      setLocalError(validationMessage);
      return;
    }

    if (data.action === "create" && taskProvider.isLinear) {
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
        setLocalError(response.error ?? t("Failed to confirm task"));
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

  const header: ActionHeaderInfo = {
    provider: taskProvider.logo,
    icon: CheckListIcon,
    verb:
      taskProvider.noun === "issue"
        ? data.action === "create"
          ? t("Create issue")
          : data.action === "assign"
            ? t("Assign issue")
            : t("Update issue")
        : data.action === "create"
          ? t("Create task")
          : data.action === "assign"
            ? t("Assign task")
            : t("Update task"),
    target:
      [taskProvider.name, data.taskIdentifier].filter(Boolean).join(" · ") ||
      undefined,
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
    t("Untitled task");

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

  if (state === "executing") {
    return (
      <TaskExecutionProgress
        header={header}
        title={title}
        message={executingMessage(data.action, taskProvider.name)}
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
        header={header}
        providerType={data.providerType}
        action={data.action}
        task={
          task
            ? {
                key: task.key,
                title: task.title ?? title,
                url: task.url,
                priority: task.priority,
                dueDate: task.dueDate,
                assignee: task.assignee,
              }
            : { title }
        }
      />
    );
  }

  if (state === "cancelled") {
    return <TaskCancelledCard header={header} title={title} />;
  }

  const assigneeLabel =
    selectedAssignee?.displayName ??
    selectedAssignee?.name ??
    initialAssigneeFallbackLabel ??
    undefined;

  const seenDiffLabels = new Set<string>();
  const diffRows = changedFieldKeys.flatMap((key) => {
    const label = getTaskFieldLabel(key);
    // Several assignee keys share one label; show the first.
    if (seenDiffLabels.has(label)) return [];
    seenDiffLabels.add(label);
    return [
      {
        label,
        current: data.currentValues?.[key],
        next: data.proposedChanges?.[key],
      },
    ];
  });
  const dueLabel = editDueDate
    ? formatDiffValue(toDueDateTimestamp(editDueDate))
    : null;

  return (
    <ApprovalCard
      header={header}
      pendingId={data.pendingId}
      title={title}
      description={
        assigneeLabel
          ? data.action === "assign"
            ? t("Assign to · {name}", { name: assigneeLabel })
            : t("Assignee · {name}", { name: assigneeLabel })
          : undefined
      }
      editing={expanded}
      onToggleEdit={() => setExpanded((current) => !current)}
      error={
        parsedError ? (
          <span>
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
          </span>
        ) : null
      }
      approveLabel={
        data.action === "create"
          ? t("Create task")
          : data.action === "assign"
            ? t("Approve assignment")
            : t("Approve changes")
      }
      approveDisabled={state !== "pending" || Boolean(validationMessage)}
      busy={state !== "pending"}
      onApprove={() => void handleConfirm()}
      onCancel={() => void handleCancel()}
      editor={
        <ChatFieldGrid>
          {data.action !== "assign" ? (
            <ChatField label={t("Title")} full>
              <Input
                value={editTitle}
                onChange={(event) => setEditTitle(event.target.value)}
                placeholder={t("Task title")}
                className={chatInputClass}
              />
            </ChatField>
          ) : null}
          {data.action !== "assign" ? (
            <ChatField label={t("Description")} full>
              <Textarea
                value={editDescription}
                onChange={(event) => setEditDescription(event.target.value)}
                placeholder={t("Optional context for the task")}
                className={chatTextareaClass}
              />
            </ChatField>
          ) : null}
          {data.action !== "assign" ? (
            <ChatField label={t("Priority")}>
              <Select value={editPriority} onValueChange={setEditPriority}>
                <SelectTrigger className={chatInputClass}>
                  <SelectValue placeholder={t("Select priority")} />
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
          ) : null}
          {data.action === "update" ? (
            <ChatField label={t("Status")}>
              <Select
                value={editStatus}
                onValueChange={(value) =>
                  setEditStatus(value as NormalizedTaskStatus)
                }
              >
                <SelectTrigger className={chatInputClass}>
                  <SelectValue placeholder={t("Select status")} />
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
          {data.action !== "assign" ? (
            <ChatField label={t("Due date")}>
              <DatePicker
                value={editDueDate}
                onChange={setEditDueDate}
                onClear={() => setEditDueDate("")}
                className={chatInputClass}
              />
            </ChatField>
          ) : null}
          <ChatField label={t("Assignee")} full={data.action === "assign"}>
            <div className="rounded-lg border border-border bg-chat-inset">
              <LinearAssigneePicker
                members={teamMembers}
                value={editAssigneeValue}
                onValueChange={setEditAssigneeValue}
                fallbackLabel={initialAssigneeFallbackLabel}
              />
            </div>
          </ChatField>
        </ChatFieldGrid>
      }
    >
      {editDescription.trim() && !expanded ? (
        <p
          dir="auto"
          className="mt-2 line-clamp-3 text-small leading-5 text-muted-foreground"
        >
          {editDescription.trim()}
        </p>
      ) : null}
      {!expanded ? (
        <PropList>
          {data.action !== "update" &&
          editPriority &&
          editPriority !== "MEDIUM" ? (
            <PropChip>{humanizeEnum(editPriority)}</PropChip>
          ) : null}
          {data.action !== "update" && dueLabel && editDueDate ? (
            <PropChip>{dueLabel}</PropChip>
          ) : null}
          {validationMessage ? (
            <PropChip tone="warning">{validationMessage}</PropChip>
          ) : null}
        </PropList>
      ) : null}
      {diffRows.length > 0 && !expanded ? (
        <dl
          aria-label={t("Current vs proposed")}
          className="mt-2.5 grid grid-cols-[minmax(4.5rem,auto)_1fr] gap-x-3 gap-y-1.5 text-small leading-5"
        >
          {diffRows.map((row) => (
            <div key={row.label} className="contents">
              <dt className="text-chat-faint">{row.label}</dt>
              <dd className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
                <span className="text-chat-faint line-through">
                  {humanizeEnum(formatDiffValue(row.current))}
                </span>
                <span
                  aria-hidden="true"
                  className="text-chat-faint rtl:-scale-x-100 inline-block"
                >
                  →
                </span>
                <span className="min-w-0 text-foreground">
                  {humanizeEnum(formatDiffValue(row.next))}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </ApprovalCard>
  );
}
