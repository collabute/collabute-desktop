import { HugeiconsIcon, SpinnerGapIcon } from "@renderer/lib/hugeicons";
import {
  CheckmarkCircle01Icon,
  CircleIcon,
  Copy01Icon,
  Link01Icon,
  NineCircleIcon,
  RotateClockwiseIcon,
} from "@hugeicons/core-free-icons";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import type {
  ExternalTask,
  LinearTeamMember,
  NormalizedTaskPriority,
  NormalizedTaskStatus,
  RecordingState,
  TeamMember,
} from "@shared/types";
import type { RedirectToHomeChatHandler } from "@renderer/features/chat/lib/redirect-home-chat";
import {
  useExternalTask,
  useLinearTeamMembers,
  useUpdateExternalTask,
} from "@renderer/features/tasks/hooks/use-external-task-queries";
import {
  createTaskDetailDraft,
  taskDetailDraftHasChanges,
  type TaskDetailDraft,
  useTaskDetailAutosave,
} from "@renderer/features/tasks/hooks/use-task-detail-autosave";
import { useJiraTeamMembers } from "@renderer/features/integrations/hooks/use-jira-queries";
import { useTeamMembers } from "@renderer/features/settings/hooks/use-team-queries";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
import { Button } from "@renderer/components/ui/button";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@renderer/components/ui/breadcrumb";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { DatePicker } from "@renderer/components/ui/date-picker";
import { TaskDetailLoading, TaskTitleEditor } from "./task-detail-workspace";
import { LinearAssigneePicker } from "./linear-assignee-picker";
import {
  buildMemberImageByUserId,
  resolveTaskAssigneeAvatarUrl,
} from "@renderer/features/tasks/lib/resolve-task-assignee-avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@renderer/components/ui/select";
import {
  TaskDetailImplementSlot,
  TaskDetailImplementToolbarButton,
  useTaskDetailImplementation,
} from "@renderer/features/implementations/components/task-detail-implement";
import { FloatingAskBar } from "@renderer/features/chat/components/floating-ask-bar";
import {
  TaskDetailChecklistCard,
  TaskDetailPageContent,
  TaskDetailPropertiesList,
  TaskDetailPropertyRow,
  TaskDetailSection,
  TaskDetailToolbar,
  getTaskPriorityToneClassName,
  getTaskStatusToneClassName,
  mergeProseWithChecklistLines,
  parseTaskChecklistItems,
  stripChecklistLines,
  taskDetailAssigneeTriggerClassName,
  taskDetailDateTriggerClassName,
  taskDetailTonePillTriggerClassName,
  toggleTaskChecklistItem,
} from "./task-detail-layout";

interface TaskDetailProps {
  taskId: string;
  onOpenSettings?: () => void;
  onBackToTasks?: () => void;
  onViewProjectTasks?: (projectId: string) => void;
  onRedirectToHomeChat: RedirectToHomeChatHandler;
  recording?: RecordingState | null;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
}

type ActionKey = "copyKey" | "open";
type ActionFeedbackPhase = "idle" | "pending" | "success" | "error" | "info";

type ActionFeedback = {
  phase: ActionFeedbackPhase;
  label?: string;
  detail?: string;
  version: number;
};

type ActionPresentation = {
  label: string;
  icon?: ReactNode;
};

const STATUS_OPTIONS: Array<{
  value: NormalizedTaskStatus;
  label: string;
  className: string;
}> = [
  {
    value: "BACKLOG",
    label: t("Backlog"),
    className: "text-muted-foreground",
  },
  { value: "TODO", label: t("To do"), className: "text-[var(--tone-sky)]" },
  {
    value: "IN_PROGRESS",
    label: t("In progress"),
    className: "text-[var(--tone-sand)]",
  },
  {
    value: "IN_REVIEW",
    label: t("In review"),
    className: "text-[var(--tone-lilac)]",
  },
  {
    value: "DONE",
    label: t("Done"),
    className: "text-[var(--tone-mint)]",
  },
  {
    value: "CANCELLED",
    label: t("Cancelled"),
    className: "text-[var(--tone-rose)]",
  },
];

const PRIORITY_OPTIONS: Array<{
  value: NormalizedTaskPriority;
  label: string;
  className: string;
}> = [
  {
    value: "NONE",
    label: t("No priority"),
    className: "text-muted-foreground",
  },
  { value: "LOW", label: t("Low"), className: "text-[var(--tone-mint)]" },
  { value: "MEDIUM", label: t("Medium"), className: "text-[var(--tone-sand)]" },
  { value: "HIGH", label: t("High"), className: "text-[var(--tone-peach)]" },
  { value: "URGENT", label: t("Urgent"), className: "text-destructive" },
];

/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD
 *
 * Read top-to-bottom. Each `at` value is ms after mount.
 *
 *    0ms   header fades in
 *   40ms   content sections settle upward
 *  action pending states crossfade into spinners
 *  action success states settle briefly before clearing
 *  action errors tint and shake for emphasis
 * ───────────────────────────────────────────────────────── */

const TIMING = {
  headerEnter: 0, // header becomes visible immediately
  contentEnter: 40, // main sections settle upward
  actionHoldSuccess: 1400, // successful action feedback remains visible
  actionHoldInfo: 1500, // neutral save feedback remains visible
  actionHoldError: 2200, // error feedback remains visible long enough to read
};

const MOTION = {
  offsetY: 10, // base vertical entrance offset
  transition: { duration: 0.18, ease: [0.2, 0.8, 0.2, 1] as const },
  spring: { type: "spring" as const, stiffness: 380, damping: 32 },
  feedbackTransition: { duration: 0.16, ease: [0.2, 0.8, 0.2, 1] as const },
  shake: [0, -6, 5, -4, 3, -2, 0],
  shakeTransition: { duration: 0.34, ease: [0.2, 0.8, 0.2, 1] as const },
};

const ACTION_KEYS: ActionKey[] = ["copyKey", "open"];

function createActionFeedbackState(): Record<ActionKey, ActionFeedback> {
  return {
    copyKey: { phase: "idle", version: 0 },
    open: { phase: "idle", version: 0 },
  };
}

function mapOrgMemberToAssigneePickerMember(
  member: TeamMember
): LinearTeamMember {
  const label = member.name?.trim() || member.email;

  return {
    id: member.userId,
    name: label,
    email: member.email,
    displayName: label,
    avatarUrl: member.image ?? undefined,
    active: true,
    externalId: member.userId,
  };
}

export function TaskDetail({
  taskId,
  onOpenSettings,
  onBackToTasks,
  onViewProjectTasks,
  onRedirectToHomeChat,
  recording,
  onStartRecording,
  onStopRecording,
}: TaskDetailProps) {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const {
    data: task,
    isLoading,
    error,
    refetch,
  } = useExternalTask(taskId, { pollWhileOpen: true });
  const isLinear = task?.providerType?.toUpperCase() === "LINEAR";
  const isJira = task?.providerType?.toUpperCase() === "JIRA";
  const isNativeTask = task?.providerType?.toUpperCase() === "COLLABUTE";
  const implementPanel = useTaskDetailImplementation(task ?? undefined);
  const { data: linearMembers = [], error: linearMembersError } =
    useLinearTeamMembers(isLinear);
  const { data: jiraMembers = [] } = useJiraTeamMembers(isJira);
  const { data: orgMembers = [], error: orgMembersError } = useTeamMembers({
    enabled: isNativeTask,
  });
  const teamMembers = isNativeTask
    ? orgMembers.map(mapOrgMemberToAssigneePickerMember)
    : isJira
      ? jiraMembers.map((m) => ({
          id: m.accountId,
          name: m.displayName,
          email: m.emailAddress ?? "",
          displayName: m.displayName,
          avatarUrl: m.avatarUrls?.["48x48"],
          active: m.active,
          externalId: m.accountId,
        }))
      : linearMembers;
  const teamMembersError = isNativeTask ? orgMembersError : linearMembersError;
  const resolvedTaskAssigneeAvatar = useMemo(() => {
    if (!task) return null;
    return resolveTaskAssigneeAvatarUrl(
      task,
      buildMemberImageByUserId(orgMembers)
    );
  }, [task, orgMembers]);
  const updateTask = useUpdateExternalTask();
  const [draft, setDraft] = useState<TaskDetailDraft | null>(null);
  const [draftTaskId, setDraftTaskId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<
    Record<ActionKey, ActionFeedback>
  >(createActionFeedbackState);
  const actionResetTimersRef = useRef<Partial<Record<ActionKey, number>>>({});
  const previousTaskRef = useRef<ExternalTask | null>(null);

  const { autosave, isSaving } = useTaskDetailAutosave({
    task: task ?? undefined,
    draft,
    updateTask,
    onDraftSynced: setDraft,
  });

  useEffect(() => {
    if (!task) return;

    const previousTask = previousTaskRef.current;
    const isSameTask = draftTaskId === task.id;

    if (isSameTask && draft !== null) {
      const draftDiffersFromTask = taskDetailDraftHasChanges(
        createTaskDetailDraft(task),
        draft
      );
      if (!draftDiffersFromTask) {
        previousTaskRef.current = task;
        return;
      }

      const hasLocalDraftChanges =
        previousTask !== null &&
        draftTaskId === previousTask.id &&
        taskDetailDraftHasChanges(createTaskDetailDraft(previousTask), draft);

      if (hasLocalDraftChanges || isSaving) {
        previousTaskRef.current = task;
        return;
      }
    }

    if (!isSameTask) {
      for (const key of ACTION_KEYS) {
        const timer = actionResetTimersRef.current[key];
        if (timer) {
          window.clearTimeout(timer);
        }
      }
      actionResetTimersRef.current = {};
      setActionFeedback(createActionFeedbackState());
    }

    setDraft(createTaskDetailDraft(task));
    setDraftTaskId(task.id);
    previousTaskRef.current = task;
  }, [task, draft, draftTaskId, isSaving]);

  useEffect(
    () => () => {
      for (const key of ACTION_KEYS) {
        const timer = actionResetTimersRef.current[key];
        if (timer) {
          window.clearTimeout(timer);
        }
      }
    },
    []
  );

  const statusStyle = useMemo(
    () =>
      STATUS_OPTIONS.find(
        (option) => option.value === (draft?.status ?? task?.status)
      ),
    [draft?.status, task?.status]
  );
  const priorityStyle = useMemo(
    () =>
      PRIORITY_OPTIONS.find(
        (option) => option.value === (draft?.priority ?? task?.priority)
      ),
    [draft?.priority, task?.priority]
  );
  const teamMembersErrorMessage =
    teamMembersError instanceof Error
      ? teamMembersError.message
      : isNativeTask
        ? t("Failed to load organization members.")
        : t("Failed to load Linear team members.");

  const isLinearTask = isLinear;
  const checklistItems = useMemo(
    () => parseTaskChecklistItems(draft?.description ?? ""),
    [draft?.description]
  );

  const clearActionResetTimer = (key: ActionKey) => {
    const timer = actionResetTimersRef.current[key];
    if (!timer) return;
    window.clearTimeout(timer);
    delete actionResetTimersRef.current[key];
  };

  const setTimedActionFeedback = (
    key: ActionKey,
    next: Omit<ActionFeedback, "version">,
    duration: number
  ) => {
    clearActionResetTimer(key);
    setActionFeedback((current) => ({
      ...current,
      [key]: {
        ...next,
        version: current[key].version + 1,
      },
    }));
    actionResetTimersRef.current[key] = window.setTimeout(() => {
      setActionFeedback((current) => ({
        ...current,
        [key]: {
          phase: "idle",
          version: current[key].version + 1,
        },
      }));
      delete actionResetTimersRef.current[key];
    }, duration);
  };

  const setImmediateActionFeedback = (
    key: ActionKey,
    next: Omit<ActionFeedback, "version">
  ) => {
    clearActionResetTimer(key);
    setActionFeedback((current) => ({
      ...current,
      [key]: {
        ...next,
        version: current[key].version + 1,
      },
    }));
  };

  const handleOpenExternal = async () => {
    if (!task?.externalUrl) return;

    setImmediateActionFeedback("open", {
      phase: "pending",
      label: t("Opening…"),
    });

    try {
      const result = await window.collabute.shell.openExternal(
        task.externalUrl
      );
      if (!result.success) {
        setTimedActionFeedback(
          "open",
          {
            phase: "error",
            label: t("Open failed"),
            detail: t("Could not open the external task URL"),
          },
          TIMING.actionHoldError
        );
        return;
      }

      setTimedActionFeedback(
        "open",
        {
          phase: "success",
          label: t("Opened"),
        },
        TIMING.actionHoldSuccess
      );
    } catch (openError) {
      setTimedActionFeedback(
        "open",
        {
          phase: "error",
          label: t("Open failed"),
          detail:
            openError instanceof Error
              ? openError.message
              : t("Could not open the external task URL"),
        },
        TIMING.actionHoldError
      );
    }
  };

  const handleCopyKey = async () => {
    if (!task?.externalKey) return;

    try {
      await window.collabute.clipboard.writeText(task.externalKey);
      setTimedActionFeedback(
        "copyKey",
        {
          phase: "success",
          label: t("Copied"),
        },
        TIMING.actionHoldSuccess
      );
    } catch (copyError) {
      setTimedActionFeedback(
        "copyKey",
        {
          phase: "error",
          label: t("Copy failed"),
          detail:
            copyError instanceof Error
              ? copyError.message
              : t("Could not copy the task key"),
        },
        TIMING.actionHoldError
      );
    }
  };

  if (isLoading) return <TaskDetailLoading />;

  if (!task) {
    return (
      <div className="flex h-full items-center justify-center px-4">
        <div className="max-w-md rounded-xl border border-border bg-card/60 p-4 text-center">
          <p className="text-sm font-medium text-foreground">
            {t("Could not load task details")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {error instanceof Error ? error.message : t("Please try again.")}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3 gap-1.5"
            onClick={() => refetch()}
          >
            <HugeiconsIcon icon={RotateClockwiseIcon} size={14} />
            {t("Retry")}
          </Button>
        </div>
      </div>
    );
  }

  if (!draft || draftTaskId !== task.id) return <TaskDetailLoading />;

  return (
    <div className="@container/task relative flex h-full min-h-0 min-w-0 flex-col bg-background">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <TaskDetailPageContent
          withAiBar={isLinear || isJira}
          className="max-w-[1040px] px-5 pt-6 @[860px]/task:px-8 @[860px]/task:pt-8"
        >
          <motion.div
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              ...MOTION.transition,
              delay: shouldReduceMotion ? 0 : TIMING.headerEnter / 1000,
            }}
          >
            <div className="space-y-5 pb-7">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-3">
                <Breadcrumb className="min-w-0">
                  <BreadcrumbList>
                    <BreadcrumbItem>
                      <BreadcrumbLink onClick={onBackToTasks}>
                        {t("Tasks")}
                      </BreadcrumbLink>
                    </BreadcrumbItem>
                    {task.projectId && task.projectName ? (
                      <>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem>
                          <BreadcrumbLink
                            onClick={() =>
                              onViewProjectTasks?.(task.projectId!)
                            }
                            className="max-w-[200px] truncate"
                          >
                            <bdi>{task.projectName}</bdi>
                          </BreadcrumbLink>
                        </BreadcrumbItem>
                      </>
                    ) : null}
                    <BreadcrumbSeparator />
                    <BreadcrumbItem>
                      <BreadcrumbPage
                        className={cn(
                          "max-w-[160px] truncate",
                          task.externalKey && "font-mono tabular-nums"
                        )}
                      >
                        {task.externalKey || t("Task")}
                      </BreadcrumbPage>
                    </BreadcrumbItem>
                  </BreadcrumbList>
                </Breadcrumb>

                <TaskDetailToolbar className="flex-1 justify-start">
                  {task.externalKey ? (
                    <ActionStatusButton
                      feedback={actionFeedback.copyKey}
                      states={{
                        idle: {
                          label: t("Copy key"),
                          icon: <HugeiconsIcon icon={Copy01Icon} size={14} />,
                        },
                        pending: {
                          label: actionFeedback.copyKey.label ?? t("Copying…"),
                          icon: (
                            <SpinnerGapIcon
                              size={14}
                              weight="bold"
                              className="animate-spin"
                            />
                          ),
                        },
                        success: {
                          label: actionFeedback.copyKey.label ?? t("Copied"),
                          icon: (
                            <HugeiconsIcon
                              icon={CheckmarkCircle01Icon}
                              size={14}
                              weight="fill"
                            />
                          ),
                        },
                        error: {
                          label:
                            actionFeedback.copyKey.label ?? t("Copy failed"),
                          icon: (
                            <HugeiconsIcon
                              icon={NineCircleIcon}
                              size={14}
                              weight="fill"
                            />
                          ),
                        },
                      }}
                      shouldReduceMotion={shouldReduceMotion}
                      variant="outline"
                      size="xs"
                      className="h-7 rounded-full px-3"
                      onClick={() => void handleCopyKey()}
                      disabled={actionFeedback.copyKey.phase === "pending"}
                      aria-label={t("Copy task key")}
                      title={t("Copy task key")}
                    />
                  ) : null}
                  {!isNativeTask ? (
                    <ActionStatusButton
                      feedback={actionFeedback.open}
                      states={{
                        idle: {
                          label: isLinearTask
                            ? t("Open in Linear")
                            : t("Open in Jira"),
                          icon: isLinearTask ? (
                            <LinearLogoMark />
                          ) : (
                            <HugeiconsIcon icon={Link01Icon} size={14} />
                          ),
                        },
                        pending: {
                          label: actionFeedback.open.label ?? t("Opening…"),
                          icon: (
                            <SpinnerGapIcon
                              size={14}
                              weight="bold"
                              className="animate-spin"
                            />
                          ),
                        },
                        success: {
                          label: actionFeedback.open.label ?? t("Opened"),
                          icon: (
                            <HugeiconsIcon
                              icon={CheckmarkCircle01Icon}
                              size={14}
                              weight="fill"
                            />
                          ),
                        },
                        error: {
                          label: actionFeedback.open.label ?? t("Open failed"),
                          icon: (
                            <HugeiconsIcon
                              icon={NineCircleIcon}
                              size={14}
                              weight="fill"
                            />
                          ),
                        },
                      }}
                      shouldReduceMotion={shouldReduceMotion}
                      variant="outline"
                      size="xs"
                      className="h-7 rounded-full px-3"
                      onClick={() => void handleOpenExternal()}
                      disabled={
                        !task.externalUrl ||
                        actionFeedback.open.phase === "pending"
                      }
                      aria-label={
                        isLinearTask ? t("Open in Linear") : t("Open task")
                      }
                      title={
                        isLinearTask ? t("Open in Linear") : t("Open task")
                      }
                    />
                  ) : null}
                  <span
                    role="status"
                    aria-live="polite"
                    className="ms-auto min-w-16 text-end text-xs text-muted-foreground"
                  >
                    {autosave.error
                      ? t("Not saved")
                      : isSaving ||
                          taskDetailDraftHasChanges(
                            createTaskDetailDraft(task),
                            draft
                          )
                        ? t("Saving…")
                        : t("Saved")}
                  </span>
                  <TaskDetailImplementToolbarButton
                    panel={implementPanel}
                    visible={isLinear || isJira}
                  />
                </TaskDetailToolbar>
              </div>

              <TaskTitleEditor
                value={draft.title}
                onChange={(title) =>
                  setDraft((current) =>
                    current ? { ...current, title } : current
                  )
                }
                invalid={autosave.error === t("Title is required")}
              />
              {autosave.error && (
                <InlineNotice tone="error" className="max-w-xl">
                  <span
                    id={
                      autosave.error === t("Title is required")
                        ? "task-title-error"
                        : undefined
                    }
                  >
                    {autosave.error}
                  </span>
                  {autosave.error !== t("Title is required") && (
                    <button
                      type="button"
                      className="ms-2 underline underline-offset-2"
                      onClick={() => autosave.retry()}
                    >
                      {t("Retry")}
                    </button>
                  )}
                </InlineNotice>
              )}
            </div>
            <div className="grid gap-7 @[860px]/task:grid-cols-[minmax(0,1fr)_224px] @[860px]/task:gap-8">
              <aside
                aria-label={t("Task properties")}
                className="min-w-0 border-b border-border pb-6 @[860px]/task:col-start-2 @[860px]/task:row-start-1 @[860px]/task:border-b-0 @[860px]/task:border-s @[860px]/task:ps-6 @[860px]/task:pb-0"
              >
                <h2 className="text-eyebrow mb-3">{t("Properties")}</h2>
                <TaskDetailPropertiesList className="grid grid-cols-1 gap-x-6 gap-y-1 space-y-0 @[480px]/task:grid-cols-2 @[860px]/task:grid-cols-1">
                  <TaskDetailPropertyRow compact label={t("Status")}>
                    <Select
                      value={draft.status}
                      onValueChange={(value) =>
                        setDraft((current) =>
                          current
                            ? {
                                ...current,
                                status: value as NormalizedTaskStatus,
                              }
                            : current
                        )
                      }
                    >
                      <SelectTrigger
                        aria-label={t("Task status")}
                        className={cn(
                          taskDetailTonePillTriggerClassName,
                          getTaskStatusToneClassName(draft.status)
                        )}
                      >
                        <HugeiconsIcon icon={CircleIcon} size={12} />
                        {statusStyle?.label ?? t("Backlog")}
                      </SelectTrigger>
                      <SelectContent>
                        {STATUS_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TaskDetailPropertyRow>

                  <TaskDetailPropertyRow compact label={t("Assignee")}>
                    <LinearAssigneePicker
                      members={teamMembers}
                      value={draft.assigneeExternalId}
                      onValueChange={(value) =>
                        setDraft((current) =>
                          current
                            ? {
                                ...current,
                                assigneeExternalId: value,
                              }
                            : current
                        )
                      }
                      fallbackLabel={
                        task?.assigneeExternalId === draft.assigneeExternalId
                          ? (task.assigneeName ?? undefined)
                          : undefined
                      }
                      fallbackAvatarUrl={
                        task?.assigneeExternalId === draft.assigneeExternalId
                          ? resolvedTaskAssigneeAvatar
                          : null
                      }
                      errorMessage={
                        teamMembersError ? teamMembersErrorMessage : undefined
                      }
                      emptyMembersMessage={
                        isNativeTask
                          ? t("No organization members found.")
                          : undefined
                      }
                      size="chip"
                      triggerClassName={taskDetailAssigneeTriggerClassName}
                    />
                  </TaskDetailPropertyRow>

                  <TaskDetailPropertyRow compact label={t("Due date")}>
                    <DatePicker
                      value={draft.dueDate || undefined}
                      onChange={(value) =>
                        setDraft((current) =>
                          current ? { ...current, dueDate: value } : current
                        )
                      }
                      onClear={() =>
                        setDraft((current) =>
                          current ? { ...current, dueDate: "" } : current
                        )
                      }
                      displayFormat="MMM d, yyyy"
                      placeholder={t("No date")}
                      className={taskDetailDateTriggerClassName}
                    />
                  </TaskDetailPropertyRow>

                  <TaskDetailPropertyRow compact label={t("Priority")}>
                    <Select
                      value={draft.priority}
                      onValueChange={(value) =>
                        setDraft((current) =>
                          current
                            ? {
                                ...current,
                                priority: value as NormalizedTaskPriority,
                              }
                            : current
                        )
                      }
                    >
                      <SelectTrigger
                        aria-label={t("Task priority")}
                        className={cn(
                          taskDetailTonePillTriggerClassName,
                          getTaskPriorityToneClassName(draft.priority)
                        )}
                      >
                        {priorityStyle?.label ?? t("No priority")}
                      </SelectTrigger>
                      <SelectContent>
                        {PRIORITY_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TaskDetailPropertyRow>
                </TaskDetailPropertiesList>
              </aside>

              <motion.div
                initial={
                  shouldReduceMotion
                    ? { opacity: 1 }
                    : { opacity: 0, y: MOTION.offsetY }
                }
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  ...MOTION.transition,
                  delay: shouldReduceMotion ? 0 : TIMING.contentEnter / 1000,
                }}
                className="min-w-0 max-w-[640px] space-y-7 @[860px]/task:col-start-1 @[860px]/task:row-start-1"
              >
                <TaskDetailSection title={t("Description")}>
                  <LinearDescriptionEditor
                    value={draft.description}
                    onChange={(description) =>
                      setDraft((current) =>
                        current ? { ...current, description } : current
                      )
                    }
                    hideChecklistsInEditor={checklistItems.length > 0}
                  />
                </TaskDetailSection>

                {checklistItems.length > 0 ? (
                  <TaskDetailChecklistCard
                    items={checklistItems}
                    onToggleItem={(index) =>
                      setDraft((current) =>
                        current
                          ? {
                              ...current,
                              description: toggleTaskChecklistItem(
                                current.description,
                                index
                              ),
                            }
                          : current
                      )
                    }
                  />
                ) : null}
                <TaskDetailImplementSlot
                  panel={implementPanel}
                  visible={isLinear || isJira}
                  onOpenSettings={onOpenSettings}
                />
              </motion.div>
            </div>
          </motion.div>
        </TaskDetailPageContent>
      </div>

      {(isLinear || isJira) && (
        <FloatingAskBar
          placeholder={t("Ask about this task…")}
          onRedirectToHomeChat={onRedirectToHomeChat}
          recording={recording}
          onStartRecording={onStartRecording}
          onStopRecording={onStopRecording}
        />
      )}
    </div>
  );
}

type DescriptionFormat =
  | "bold"
  | "italic"
  | "underline"
  | "strikeThrough"
  | "code"
  | "h2"
  | "h3"
  | "bullet"
  | "numbered"
  | "checklist"
  | "quote"
  | "divider";

const DESCRIPTION_COMMANDS: Array<{
  label: string;
  hint: string;
  format: DescriptionFormat;
}> = [
  { label: t("Heading 2"), hint: "##", format: "h2" },
  { label: t("Heading 3"), hint: "###", format: "h3" },
  { label: t("Bulleted list"), hint: "•", format: "bullet" },
  { label: t("Numbered list"), hint: "1.", format: "numbered" },
  { label: t("Checklist"), hint: "☐", format: "checklist" },
  { label: t("Quote"), hint: ">", format: "quote" },
  { label: t("Code"), hint: "</>", format: "code" },
  { label: t("Divider"), hint: "—", format: "divider" },
];

function LinearDescriptionEditor({
  value,
  onChange,
  hideChecklistsInEditor = false,
}: {
  value: string;
  onChange: (value: string) => void;
  hideChecklistsInEditor?: boolean;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const isFocusedRef = useRef(false);
  const [isFocused, setIsFocused] = useState(false);
  const [showSelectionToolbar, setShowSelectionToolbar] = useState(false);
  const [showSlashMenu, setShowSlashMenu] = useState(false);

  const editorMarkdown = hideChecklistsInEditor
    ? stripChecklistLines(value)
    : value;

  useLayoutEffect(() => {
    const editor = editorRef.current;
    if (!editor || isFocusedRef.current) return;

    const currentMarkdown = hideChecklistsInEditor
      ? mergeProseWithChecklistLines(editorHtmlToMarkdown(editor), value)
      : editorHtmlToMarkdown(editor);

    if (currentMarkdown === value) return;

    editor.innerHTML = markdownToEditorHtml(editorMarkdown);
  }, [editorMarkdown, hideChecklistsInEditor, value]);

  useEffect(() => {
    const updateSelectionToolbar = () => {
      const selection = window.getSelection();
      const selectedNode = selection?.anchorNode;
      setShowSelectionToolbar(
        Boolean(
          isFocused &&
          selection &&
          !selection.isCollapsed &&
          selectedNode &&
          editorRef.current?.contains(selectedNode)
        )
      );
    };

    document.addEventListener("selectionchange", updateSelectionToolbar);
    return () =>
      document.removeEventListener("selectionchange", updateSelectionToolbar);
  }, [isFocused]);

  const emitChange = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;

    const prose = editorHtmlToMarkdown(editor);
    onChange(
      hideChecklistsInEditor
        ? mergeProseWithChecklistLines(prose, value)
        : prose
    );
  }, [hideChecklistsInEditor, onChange, value]);

  const runFormat = useCallback(
    (format: DescriptionFormat) => {
      const editor = editorRef.current;
      if (!editor) return;

      editor.focus();
      switch (format) {
        case "bold":
        case "italic":
        case "underline":
        case "strikeThrough":
          document.execCommand(format);
          break;
        case "code":
          document.execCommand("formatBlock", false, "pre");
          break;
        case "h2":
          document.execCommand("formatBlock", false, "h2");
          break;
        case "h3":
          document.execCommand("formatBlock", false, "h3");
          break;
        case "bullet":
          document.execCommand("insertUnorderedList");
          break;
        case "numbered":
          document.execCommand("insertOrderedList");
          break;
        case "checklist": {
          document.execCommand("insertUnorderedList");
          const selection = window.getSelection();
          const currentElement = selection?.anchorNode?.parentElement;
          const item = currentElement?.closest("li");
          if (item && !item.querySelector('input[type="checkbox"]')) {
            item.insertAdjacentHTML(
              "afterbegin",
              `<input type="checkbox" contenteditable="false" aria-label="${escapeHtml(t("Complete item"))}" /> `
            );
          }
          break;
        }
        case "quote":
          document.execCommand("formatBlock", false, "blockquote");
          break;
        case "divider":
          document.execCommand("insertHorizontalRule");
          break;
      }

      setShowSlashMenu(false);
      emitChange();
    },
    [emitChange]
  );

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const modifier = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();

    if (modifier && key === "b") {
      event.preventDefault();
      runFormat("bold");
    } else if (modifier && key === "i") {
      event.preventDefault();
      runFormat("italic");
    } else if (modifier && key === "u") {
      event.preventDefault();
      runFormat("underline");
    } else if (modifier && key === "e") {
      event.preventDefault();
      runFormat("code");
    } else if (modifier && event.shiftKey && key === "8") {
      event.preventDefault();
      runFormat("bullet");
    } else if (modifier && event.shiftKey && key === "9") {
      event.preventDefault();
      runFormat("numbered");
    } else if (event.key === "/") {
      setShowSlashMenu(true);
    } else if (event.key === "Escape") {
      setShowSlashMenu(false);
      setShowSelectionToolbar(false);
      editorRef.current?.blur();
    }
  };

  const chooseSlashCommand = (format: DescriptionFormat) => {
    const selection = window.getSelection();
    if (selection?.rangeCount) {
      const range = selection.getRangeAt(0);
      if (range.collapsed && range.startContainer.textContent?.endsWith("/")) {
        range.setStart(
          range.startContainer,
          Math.max(0, range.startOffset - 1)
        );
        range.deleteContents();
      }
    }
    runFormat(format);
  };

  return (
    <div className="group relative flex min-h-[120px] flex-col">
      {isFocused && showSelectionToolbar ? (
        <div className="absolute left-1/2 top-0 z-30 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border border-border bg-popover p-1 shadow-xl">
          {[
            ["B", "bold", t("Bold (⌘B)")],
            ["I", "italic", t("Italic (⌘I)")],
            ["U", "underline", t("Underline (⌘U)")],
            ["S", "strikeThrough", t("Strikethrough")],
            ["</>", "code", t("Inline code (⌘E)")],
          ].map(([label, format, title]) => (
            <button
              key={format}
              type="button"
              title={title}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => runFormat(format as DescriptionFormat)}
              className="flex h-7 min-w-7 items-center justify-center rounded px-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {isFocused && showSlashMenu ? (
        <div className="absolute start-0 top-8 z-30 w-60 overflow-hidden rounded-lg border border-border bg-popover p-1 shadow-xl">
          <p className="px-2 py-1.5 text-caption font-medium uppercase tracking-wide text-muted-foreground">
            {t("Format")}
          </p>
          {DESCRIPTION_COMMANDS.map((command) => (
            <button
              key={command.format}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => chooseSlashCommand(command.format)}
              className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-start text-sm text-foreground transition-colors hover:bg-muted"
            >
              <span>{command.label}</span>
              <span className="text-xs text-muted-foreground">
                {command.hint}
              </span>
            </button>
          ))}
        </div>
      ) : null}

      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        dir="auto"
        aria-label={t("Task description")}
        onInput={emitChange}
        onKeyDown={handleKeyDown}
        onFocus={() => {
          isFocusedRef.current = true;
          setIsFocused(true);
        }}
        onBlur={() => {
          isFocusedRef.current = false;
          setIsFocused(false);
          setShowSlashMenu(false);
          setShowSelectionToolbar(false);
          emitChange();
        }}
        onClick={(event) => {
          const checkbox = (event.target as HTMLElement).closest(
            'input[type="checkbox"]'
          );
          if (checkbox) emitChange();
        }}
        data-placeholder={t("Add a description…")}
        className="task-description-editor min-h-[120px] min-w-0 flex-1 cursor-text rounded-lg px-0 py-0 text-[15px] leading-[1.7] text-foreground outline-none focus-visible:ring-1 focus-visible:ring-ring/50 focus-visible:ring-offset-4 focus-visible:ring-offset-background [overflow-wrap:anywhere]"
      />
    </div>
  );
}

function markdownToEditorHtml(markdown: string): string {
  if (!markdown.trim()) return "<p><br /></p>";

  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: string[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (line.startsWith("```")) {
      const language = line.slice(3).trim();
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].startsWith("```")) {
        code.push(lines[index]);
        index += 1;
      }
      blocks.push(
        `<pre data-language="${escapeHtml(language)}"><code>${escapeHtml(code.join("\n"))}</code></pre>`
      );
      index += 1;
      continue;
    }

    const heading = /^(#{1,4})\s+(.+)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      blocks.push(`<h${level}>${markdownInlineToHtml(heading[2])}</h${level}>`);
      index += 1;
      continue;
    }

    const quote = /^>\s?(.*)$/.exec(line);
    if (quote) {
      blocks.push(
        `<blockquote><p>${markdownInlineToHtml(quote[1])}</p></blockquote>`
      );
      index += 1;
      continue;
    }

    if (/^(---|___|\*\*\*)\s*$/.test(line)) {
      blocks.push("<hr />");
      index += 1;
      continue;
    }

    const list = /^(\s*)([-*+] |\d+\. )(.+)$/.exec(line);
    if (list) {
      const ordered = /\d+\. /.test(list[2]);
      const items: string[] = [];
      while (index < lines.length) {
        const item = /^(\s*)([-*+] |\d+\. )(.+)$/.exec(lines[index]);
        if (!item || /\d+\. /.test(item[2]) !== ordered) break;
        const task = /^\[([ xX])\]\s+(.+)$/.exec(item[3]);
        items.push(
          task
            ? `<li><input type="checkbox" contenteditable="false"${task[1].toLowerCase() === "x" ? " checked" : ""} /> ${markdownInlineToHtml(task[2])}</li>`
            : `<li>${markdownInlineToHtml(item[3])}</li>`
        );
        index += 1;
      }
      blocks.push(
        `<${ordered ? "ol" : "ul"}>${items.join("")}</${ordered ? "ol" : "ul"}>`
      );
      continue;
    }

    // Paragraph margins provide the separation; blank Markdown lines are not
    // additional empty paragraphs in the rendered document.
    if (line.trim()) blocks.push(`<p>${markdownInlineToHtml(line)}</p>`);
    index += 1;
  }

  return blocks.join("");
}

function markdownInlineToHtml(value: string): string {
  return escapeHtml(value)
    .replace(
      /!\[([^\]]*)\]\(([^\s)]+)(?:\s+&quot;([^&]*)&quot;)?\)/g,
      '<img src="$2" alt="$1" />'
    )
    .replace(/\[([^\]]+)\]\(([^\s)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/~~([^~]+)~~/g, "<s>$1</s>")
    .replace(/_([^_]+)_/g, "<em>$1</em>");
}

function editorHtmlToMarkdown(editor: HTMLElement): string {
  return Array.from(editor.childNodes)
    .map((node) => editorBlockToMarkdown(node))
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function editorBlockToMarkdown(node: ChildNode): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (!(node instanceof HTMLElement)) return "";

  const text = editorInlineToMarkdown(node).trim();
  switch (node.tagName) {
    case "H1":
    case "H2":
    case "H3":
    case "H4":
      return `${"#".repeat(Number(node.tagName.slice(1)))} ${text}`;
    case "BLOCKQUOTE":
      return text
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n");
    case "PRE":
      return `\`\`\`\n${node.textContent?.replace(/\n$/, "") ?? ""}\n\`\`\``;
    case "HR":
      return "---";
    case "UL":
      return Array.from(node.children)
        .filter((child) => child.tagName === "LI")
        .map((item) => {
          const checkbox = item.querySelector(
            'input[type="checkbox"]'
          ) as HTMLInputElement | null;
          const content = editorInlineToMarkdown(item)
            .replace(/^\s+/, "")
            .trim();
          return checkbox
            ? `- [${checkbox.checked ? "x" : " "}] ${content}`
            : `- ${content}`;
        })
        .join("\n");
    case "OL":
      return Array.from(node.children)
        .filter((child) => child.tagName === "LI")
        .map(
          (item, index) =>
            `${index + 1}. ${editorInlineToMarkdown(item).trim()}`
        )
        .join("\n");
    default:
      return text;
  }
}

function editorInlineToMarkdown(node: ChildNode): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (!(node instanceof HTMLElement)) return "";
  if (node.tagName === "INPUT") return "";
  if (node.tagName === "BR") return "\n";
  if (node.tagName === "IMG") {
    return `![${node.getAttribute("alt") ?? ""}](${node.getAttribute("src") ?? ""})`;
  }

  const content = Array.from(node.childNodes)
    .map(editorInlineToMarkdown)
    .join("");
  switch (node.tagName) {
    case "STRONG":
    case "B":
      return `**${content}**`;
    case "EM":
    case "I":
      return `_${content}_`;
    case "S":
    case "STRIKE":
      return `~~${content}~~`;
    case "U":
      return `<u>${content}</u>`;
    case "CODE":
      return node.parentElement?.tagName === "PRE" ? content : `\`${content}\``;
    case "A":
      return `[${content}](${node.getAttribute("href") ?? ""})`;
    case "DIV":
    case "P":
      return `${content}\n`;
    default:
      return content;
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function LinearLogoMark() {
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border bg-neutral-800 shadow-sm dark:bg-white">
      <img
        src="/linear-dark.webp"
        alt="Linear"
        className="block h-3 w-3 object-contain dark:hidden"
      />
      <img
        src="/linear-icon.png"
        alt="Linear"
        className="hidden h-3 w-3 object-contain dark:block"
      />
    </span>
  );
}

function getActionButtonToneClassName(
  phase: ActionFeedbackPhase,
  variant: React.ComponentProps<typeof Button>["variant"]
): string {
  if (phase === "success") {
    return variant === "default"
      ? "bg-success text-success-foreground hover:bg-success/90"
      : "border-success/30 bg-success/10 text-success hover:bg-success/15";
  }

  if (phase === "error") {
    return variant === "default"
      ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
      : "border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/15";
  }

  if (phase === "info") {
    return variant === "default"
      ? "bg-muted text-foreground hover:bg-muted/90"
      : "border-border/70 bg-muted/60 text-foreground hover:bg-muted/70";
  }

  return "";
}

function resolveActionPresentation(
  feedback: ActionFeedback,
  states: {
    idle: ActionPresentation;
    pending?: ActionPresentation;
    success?: ActionPresentation;
    error?: ActionPresentation;
    info?: ActionPresentation;
  }
): ActionPresentation {
  if (feedback.phase === "pending") {
    return (
      states.pending ?? {
        label: feedback.label ?? states.idle.label,
        icon: (
          <SpinnerGapIcon size={14} weight="bold" className="animate-spin" />
        ),
      }
    );
  }

  if (feedback.phase === "success") {
    return (
      states.success ?? {
        label: feedback.label ?? states.idle.label,
        icon: (
          <HugeiconsIcon icon={CheckmarkCircle01Icon} size={14} weight="fill" />
        ),
      }
    );
  }

  if (feedback.phase === "error") {
    return (
      states.error ?? {
        label: feedback.label ?? states.idle.label,
        icon: <HugeiconsIcon icon={NineCircleIcon} size={14} weight="fill" />,
      }
    );
  }

  if (feedback.phase === "info") {
    return (
      states.info ?? {
        label: feedback.label ?? states.idle.label,
        icon: states.idle.icon,
      }
    );
  }

  return states.idle;
}

function ActionStatusButton({
  feedback,
  states,
  shouldReduceMotion,
  minWidthClassName,
  className,
  title,
  variant = "outline",
  size = "sm",
  iconOnly = false,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "children"> & {
  feedback: ActionFeedback;
  states: {
    idle: ActionPresentation;
    pending?: ActionPresentation;
    success?: ActionPresentation;
    error?: ActionPresentation;
    info?: ActionPresentation;
  };
  shouldReduceMotion: boolean;
  minWidthClassName?: string;
  iconOnly?: boolean;
}) {
  const presentation = resolveActionPresentation(feedback, states);

  return (
    <motion.div
      layout
      animate={
        feedback.phase === "error" && !shouldReduceMotion
          ? { x: MOTION.shake }
          : { x: 0 }
      }
      transition={
        feedback.phase === "error" && !shouldReduceMotion
          ? MOTION.shakeTransition
          : MOTION.feedbackTransition
      }
    >
      <Button
        {...props}
        variant={variant}
        size={size}
        title={feedback.detail ?? title ?? presentation.label}
        aria-label={props["aria-label"] ?? presentation.label}
        className={cn(
          "transition-[background-color,border-color,color,box-shadow] duration-200",
          className,
          feedback.phase === "pending" && "cursor-wait",
          getActionButtonToneClassName(feedback.phase, variant)
        )}
      >
        <span
          className={cn(
            "relative grid items-center",
            !iconOnly && minWidthClassName
          )}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={`${feedback.phase}-${feedback.label ?? presentation.label}-${feedback.version}`}
              className="col-start-1 row-start-1 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              initial={
                shouldReduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 4, filter: "blur(4px)" }
              }
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={
                shouldReduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: -4, filter: "blur(4px)" }
              }
              transition={MOTION.feedbackTransition}
            >
              {presentation.icon ?? null}
              {iconOnly ? null : <span>{presentation.label}</span>}
            </motion.span>
          </AnimatePresence>
        </span>
      </Button>
    </motion.div>
  );
}
