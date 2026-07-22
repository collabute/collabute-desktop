import { HugeiconsIcon, SpinnerGapIcon } from "@renderer/lib/hugeicons";
import {
  BarChartIcon,
  Cancel01Icon,
  CheckmarkCircle01Icon,
  CircleIcon,
  FloppyDiskIcon,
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
  NormalizedTaskPriority,
  NormalizedTaskStatus,
} from "@shared/types";
import {
  useExternalTask,
  useLinearTeamMembers,
  useUpdateExternalTask,
} from "@renderer/features/tasks/hooks/use-external-task-queries";
import { useJiraTeamMembers } from "@renderer/features/integrations/hooks/use-jira-queries";
import { trackShortcutUsage } from "@renderer/lib/analytics/helpers";
import { cn } from "@renderer/lib/utils";
import { Badge } from "@renderer/components/ui/badge";
import { Button } from "@renderer/components/ui/button";
import { DatePicker } from "@renderer/components/ui/date-picker";
import { Input } from "@renderer/components/ui/input";
import { LinearAssigneePicker } from "./linear-assignee-picker";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@renderer/components/ui/select";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { TaskDetailAiBar } from "./task-detail-ai-bar";

interface TaskDetailProps {
  taskId: string;
  onOpenSettings?: () => void;
}

type TaskDraft = {
  title: string;
  description: string;
  status: NormalizedTaskStatus;
  priority: NormalizedTaskPriority;
  assigneeExternalId: string | null;
  dueDate: string;
};

type ActionKey = "copyKey" | "refresh" | "open" | "save" | "discard";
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
    label: "Backlog",
    className: "text-muted-foreground",
  },
  { value: "TODO", label: "To Do", className: "text-blue-400" },
  {
    value: "IN_PROGRESS",
    label: "In Progress",
    className: "text-amber-400",
  },
  {
    value: "IN_REVIEW",
    label: "In Review",
    className: "text-purple-400",
  },
  {
    value: "DONE",
    label: "Done",
    className: "text-green-400",
  },
  {
    value: "CANCELLED",
    label: "Cancelled",
    className: "text-red-400",
  },
];

const PRIORITY_OPTIONS: Array<{
  value: NormalizedTaskPriority;
  label: string;
  className: string;
}> = [
  { value: "NONE", label: "No priority", className: "text-muted-foreground" },
  { value: "LOW", label: "Low", className: "text-green-400" },
  { value: "MEDIUM", label: "Medium", className: "text-amber-400" },
  { value: "HIGH", label: "High", className: "text-orange-400" },
  { value: "URGENT", label: "Urgent", className: "text-red-400" },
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

const ACTION_KEYS: ActionKey[] = [
  "copyKey",
  "refresh",
  "open",
  "save",
  "discard",
];

function createActionFeedbackState(): Record<ActionKey, ActionFeedback> {
  return {
    copyKey: { phase: "idle", version: 0 },
    refresh: { phase: "idle", version: 0 },
    open: { phase: "idle", version: 0 },
    save: { phase: "idle", version: 0 },
    discard: { phase: "idle", version: 0 },
  };
}

function createDraft(task: ExternalTask): TaskDraft {
  return {
    title: task.title ?? "",
    description: task.description ?? "",
    status: task.status,
    priority: task.priority,
    assigneeExternalId: task.assigneeExternalId,
    dueDate: task.dueDate?.slice(0, 10) ?? "",
  };
}

function draftHasChanges(task: ExternalTask, draft: TaskDraft): boolean {
  return (
    draft.title !== (task.title ?? "") ||
    draft.description !== (task.description ?? "") ||
    draft.status !== task.status ||
    draft.priority !== task.priority ||
    draft.assigneeExternalId !== task.assigneeExternalId ||
    draft.dueDate !== (task.dueDate?.slice(0, 10) ?? "")
  );
}

function buildTaskUpdates(task: ExternalTask, draft: TaskDraft) {
  const updates: Record<string, unknown> = {};
  const normalizedDescription = draft.description.trim();

  if (draft.title !== (task.title ?? "")) {
    updates.title = draft.title.trim();
  }

  if (draft.description !== (task.description ?? "")) {
    updates.description = normalizedDescription ? draft.description : null;
  }

  if (draft.status !== task.status) {
    updates.status = draft.status;
  }

  if (draft.priority !== task.priority) {
    updates.priority = draft.priority;
  }

  if (draft.assigneeExternalId !== task.assigneeExternalId) {
    updates.assigneeExternalId = draft.assigneeExternalId;
  }

  if (draft.dueDate !== (task.dueDate?.slice(0, 10) ?? "")) {
    updates.dueDate = draft.dueDate ? `${draft.dueDate}T12:00:00.000Z` : null;
  }

  return updates;
}

export function TaskDetail({ taskId, onOpenSettings }: TaskDetailProps) {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const {
    data: task,
    isLoading,
    isError,
    error,
    refetch,
  } = useExternalTask(taskId);
  const isLinear = task?.providerType?.toUpperCase() === "LINEAR";
  const isJira = task?.providerType?.toUpperCase() === "JIRA";
  const { data: linearMembers = [], error: linearMembersError } =
    useLinearTeamMembers(isLinear);
  const { data: jiraMembers = [] } = useJiraTeamMembers(isJira);
  const teamMembers = isJira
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
  const teamMembersError = linearMembersError;
  const updateTask = useUpdateExternalTask();
  const [draft, setDraft] = useState<TaskDraft | null>(null);
  const [draftTaskId, setDraftTaskId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<
    Record<ActionKey, ActionFeedback>
  >(createActionFeedbackState);
  const [titleHasError, setTitleHasError] = useState(false);
  const [titleErrorVersion, setTitleErrorVersion] = useState(0);
  const actionResetTimersRef = useRef<Partial<Record<ActionKey, number>>>({});
  const titleResetTimerRef = useRef<number | null>(null);
  const previousTaskRef = useRef<ExternalTask | null>(null);

  useEffect(() => {
    if (!task) return;

    const previousTask = previousTaskRef.current;
    const isSameTask = draftTaskId === task.id;

    if (isSameTask && draft !== null) {
      const draftDiffersFromTask = draftHasChanges(task, draft);
      if (!draftDiffersFromTask) {
        previousTaskRef.current = task;
        return;
      }

      const hasLocalDraftChanges =
        previousTask !== null &&
        draftTaskId === previousTask.id &&
        draftHasChanges(previousTask, draft);

      if (hasLocalDraftChanges) {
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
      clearTitleError();
      setActionFeedback(createActionFeedbackState());
    }

    setDraft(createDraft(task));
    setDraftTaskId(task.id);
    previousTaskRef.current = task;
  }, [task, draft, draftTaskId]);

  useEffect(
    () => () => {
      for (const key of ACTION_KEYS) {
        const timer = actionResetTimersRef.current[key];
        if (timer) {
          window.clearTimeout(timer);
        }
      }

      if (titleResetTimerRef.current) {
        window.clearTimeout(titleResetTimerRef.current);
      }
    },
    []
  );

  const hasChanges = Boolean(task && draft && draftHasChanges(task, draft));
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
      : "Failed to load Linear team members.";

  const isLinearTask = isLinear;
  const saveShortcutLabel =
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad/.test(navigator.platform)
      ? "Cmd+S"
      : "Ctrl+S";
  const showSaveButton = hasChanges || actionFeedback.save.phase !== "idle";
  const showDiscardButton =
    hasChanges || actionFeedback.discard.phase !== "idle";

  const clearActionResetTimer = (key: ActionKey) => {
    const timer = actionResetTimersRef.current[key];
    if (!timer) return;
    window.clearTimeout(timer);
    delete actionResetTimersRef.current[key];
  };

  const resetActionFeedback = (key: ActionKey) => {
    clearActionResetTimer(key);
    setActionFeedback((current) => ({
      ...current,
      [key]: {
        phase: "idle",
        version: current[key].version + 1,
      },
    }));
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

  const clearTitleError = () => {
    if (titleResetTimerRef.current) {
      window.clearTimeout(titleResetTimerRef.current);
      titleResetTimerRef.current = null;
    }
    setTitleHasError(false);
  };

  const triggerTitleError = () => {
    if (titleResetTimerRef.current) {
      window.clearTimeout(titleResetTimerRef.current);
    }
    setTitleHasError(true);
    setTitleErrorVersion((current) => current + 1);
    titleResetTimerRef.current = window.setTimeout(() => {
      setTitleHasError(false);
      titleResetTimerRef.current = null;
    }, TIMING.actionHoldError);
  };

  useEffect(() => {
    if (!hasChanges) return;

    if (actionFeedback.save.phase === "success") {
      resetActionFeedback("save");
    }

    if (actionFeedback.discard.phase === "success") {
      resetActionFeedback("discard");
    }
  }, [actionFeedback.discard.phase, actionFeedback.save.phase, hasChanges]);

  const handleRefresh = async () => {
    setImmediateActionFeedback("refresh", {
      phase: "pending",
      label: "Refreshing",
    });

    const result = await refetch();
    if (result.error) {
      setTimedActionFeedback(
        "refresh",
        {
          phase: "error",
          label: "Refresh failed",
          detail:
            result.error instanceof Error
              ? result.error.message
              : "Failed to refresh task details",
        },
        TIMING.actionHoldError
      );
      return;
    }

    setTimedActionFeedback(
      "refresh",
      {
        phase: "success",
        label: "Updated",
      },
      TIMING.actionHoldSuccess
    );
  };

  const handleOpenExternal = async () => {
    if (!task?.externalUrl) return;

    setImmediateActionFeedback("open", {
      phase: "pending",
      label: "Opening…",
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
            label: "Open failed",
            detail: "Could not open the external task URL",
          },
          TIMING.actionHoldError
        );
        return;
      }

      setTimedActionFeedback(
        "open",
        {
          phase: "success",
          label: "Opened",
        },
        TIMING.actionHoldSuccess
      );
    } catch (openError) {
      setTimedActionFeedback(
        "open",
        {
          phase: "error",
          label: "Open failed",
          detail:
            openError instanceof Error
              ? openError.message
              : "Could not open the external task URL",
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
          label: "Copied",
        },
        TIMING.actionHoldSuccess
      );
    } catch (copyError) {
      setTimedActionFeedback(
        "copyKey",
        {
          phase: "error",
          label: "Copy failed",
          detail:
            copyError instanceof Error
              ? copyError.message
              : "Could not copy the task key",
        },
        TIMING.actionHoldError
      );
    }
  };

  const handleDiscard = () => {
    if (!task) return;

    clearTitleError();
    setDraft(createDraft(task));
    setTimedActionFeedback(
      "discard",
      {
        phase: "success",
        label: "Discarded",
      },
      TIMING.actionHoldSuccess
    );
  };

  const handleSave = async () => {
    if (!task || !draft) return;

    if (!draft.title.trim()) {
      triggerTitleError();
      setTimedActionFeedback(
        "save",
        {
          phase: "error",
          label: "Fix title",
          detail: "Title is required",
        },
        TIMING.actionHoldError
      );
      return;
    }

    const updates = buildTaskUpdates(task, draft);

    if (Object.keys(updates).length === 0) {
      setTimedActionFeedback(
        "save",
        {
          phase: "info",
          label: "No changes",
        },
        TIMING.actionHoldInfo
      );
      return;
    }

    setImmediateActionFeedback("save", {
      phase: "pending",
      label: "Saving…",
    });

    try {
      const updatedTask = await updateTask.mutateAsync({
        taskId: task.id,
        updates,
      });

      if (!updatedTask) {
        setTimedActionFeedback(
          "save",
          {
            phase: "error",
            label: "Save failed",
            detail: "Task update did not return a task",
          },
          TIMING.actionHoldError
        );
        return;
      }

      clearTitleError();
      // Provider PATCH may not echo back all fields (e.g. Jira drops description).
      // Merge what we sent so the draft doesn't revert to empty.
      const mergedTask = { ...updatedTask };
      if (
        "description" in updates &&
        updates.description != null &&
        mergedTask.description == null
      ) {
        mergedTask.description = updates.description as string;
      }
      setDraft(createDraft(mergedTask));
      setTimedActionFeedback(
        "save",
        {
          phase: "success",
          label: "Saved",
        },
        TIMING.actionHoldSuccess
      );
    } catch (saveError) {
      setTimedActionFeedback(
        "save",
        {
          phase: "error",
          label: "Save failed",
          detail:
            saveError instanceof Error
              ? saveError.message
              : "Failed to update task",
        },
        TIMING.actionHoldError
      );
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (!hasChanges || updateTask.isPending) return;
        trackShortcutUsage("USED", {
          feature: "ticket",
          shortcut: event.metaKey ? "meta+s" : "ctrl+s",
          taskId,
        });
        void handleSave();
      }

      if (event.key === "Escape" && hasChanges) {
        event.preventDefault();
        trackShortcutUsage("USED", {
          feature: "ticket",
          shortcut: "escape",
          taskId,
        });
        handleDiscard();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    draft,
    handleDiscard,
    handleSave,
    hasChanges,
    taskId,
    updateTask.isPending,
  ]);

  if (isError || !task) {
    return (
      <div className="flex h-full items-center justify-center px-4">
        <div className="max-w-md rounded-xl border border-border bg-card/60 p-4 text-center">
          <p className="text-sm font-medium text-foreground">
            Could not load task details
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {error instanceof Error ? error.message : "Please try again."}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3 gap-1.5"
            onClick={() => refetch()}
          >
            <HugeiconsIcon icon={RotateClockwiseIcon} size={14} />
            Retry
          </Button>
        </div>
      </div>
    );
  }

  if (isLoading || !draft) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <HugeiconsIcon
            icon={RotateClockwiseIcon}
            size={16}
            className="animate-spin"
          />
          Loading task details...
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-background">
      <motion.header
        initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          ...MOTION.transition,
          delay: shouldReduceMotion ? 0 : TIMING.headerEnter / 1000,
        }}
        className="shrink-0 px-4 pt-3 pb-2"
      >
        <div className="flex flex-col gap-2">
          {/* ── Row 1: Key + actions ────────────────────────── */}
          <div className="flex items-center justify-between gap-2">
            <ActionStatusButton
              feedback={actionFeedback.copyKey}
              states={{
                idle: { label: task.externalKey || "—" },
                success: {
                  label: "Copied",
                  icon: (
                    <HugeiconsIcon
                      icon={CheckmarkCircle01Icon}
                      size={12}
                      weight="fill"
                    />
                  ),
                },
                error: {
                  label: actionFeedback.copyKey.label ?? "Copy failed",
                  icon: (
                    <HugeiconsIcon
                      icon={NineCircleIcon}
                      size={12}
                      weight="fill"
                    />
                  ),
                },
              }}
              shouldReduceMotion={shouldReduceMotion}
              variant="outline"
              size="xs"
              minWidthClassName="min-w-[72px]"
              className="font-mono tabular-nums text-primary"
              onClick={handleCopyKey}
              disabled={!task.externalKey}
              title={task.externalKey ?? undefined}
            />

            <div className="flex items-center gap-1.5">
              <ActionStatusButton
                feedback={actionFeedback.refresh}
                states={{
                  idle: {
                    label: "Refresh",
                    icon: (
                      <HugeiconsIcon icon={RotateClockwiseIcon} size={14} />
                    ),
                  },
                  pending: {
                    label: actionFeedback.refresh.label ?? "Refreshing",
                    icon: (
                      <SpinnerGapIcon
                        size={14}
                        weight="bold"
                        className="animate-spin"
                      />
                    ),
                  },
                  success: {
                    label: actionFeedback.refresh.label ?? "Updated",
                    icon: (
                      <HugeiconsIcon
                        icon={CheckmarkCircle01Icon}
                        size={14}
                        weight="fill"
                      />
                    ),
                  },
                  error: {
                    label: actionFeedback.refresh.label ?? "Refresh failed",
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
                variant="ghost"
                size="xs"
                onClick={() => void handleRefresh()}
                disabled={
                  updateTask.isPending ||
                  actionFeedback.refresh.phase === "pending"
                }
              />
              <ActionStatusButton
                feedback={actionFeedback.open}
                states={{
                  idle: {
                    label: "Open",
                    icon: isLinearTask ? <LinearLogoMark /> : undefined,
                  },
                  pending: {
                    label: actionFeedback.open.label ?? "Opening…",
                    icon: (
                      <SpinnerGapIcon
                        size={14}
                        weight="bold"
                        className="animate-spin"
                      />
                    ),
                  },
                  success: {
                    label: actionFeedback.open.label ?? "Opened",
                    icon: (
                      <HugeiconsIcon
                        icon={CheckmarkCircle01Icon}
                        size={14}
                        weight="fill"
                      />
                    ),
                  },
                  error: {
                    label: actionFeedback.open.label ?? "Open failed",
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
                variant="ghost"
                size="xs"
                onClick={() => void handleOpenExternal()}
                disabled={
                  !task.externalUrl || actionFeedback.open.phase === "pending"
                }
                aria-label={isLinearTask ? "Open in Linear" : "Open task"}
              />

              <AnimatePresence initial={false}>
                {showDiscardButton || showSaveButton ? (
                  <motion.div
                    initial={
                      shouldReduceMotion
                        ? { opacity: 1 }
                        : { opacity: 0, x: 10, scale: 0.98 }
                    }
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={
                      shouldReduceMotion
                        ? { opacity: 0 }
                        : { opacity: 0, x: 10, scale: 0.98 }
                    }
                    transition={MOTION.spring}
                    className="flex items-center gap-1.5 ml-1 pl-1.5 border-l border-border/40"
                  >
                    <AnimatePresence initial={false}>
                      {showDiscardButton ? (
                        <ActionStatusButton
                          feedback={actionFeedback.discard}
                          states={{
                            idle: {
                              label: "Discard",
                              icon: (
                                <HugeiconsIcon icon={Cancel01Icon} size={14} />
                              ),
                            },
                            success: {
                              label: "Discarded",
                              icon: (
                                <HugeiconsIcon
                                  icon={CheckmarkCircle01Icon}
                                  size={14}
                                  weight="fill"
                                />
                              ),
                            },
                          }}
                          shouldReduceMotion={shouldReduceMotion}
                          variant="ghost"
                          size="sm"
                          minWidthClassName="min-w-[92px]"
                          onClick={handleDiscard}
                          disabled={updateTask.isPending}
                          title="Discard changes (Esc)"
                        />
                      ) : null}
                    </AnimatePresence>

                    <AnimatePresence initial={false}>
                      {showSaveButton ? (
                        <ActionStatusButton
                          feedback={actionFeedback.save}
                          states={{
                            idle: {
                              label: "Save",
                              icon: (
                                <HugeiconsIcon
                                  icon={FloppyDiskIcon}
                                  size={14}
                                />
                              ),
                            },
                            pending: {
                              label: actionFeedback.save.label ?? "Saving…",
                              icon: (
                                <SpinnerGapIcon
                                  size={14}
                                  weight="bold"
                                  className="animate-spin"
                                />
                              ),
                            },
                            success: {
                              label: actionFeedback.save.label ?? "Saved",
                              icon: (
                                <HugeiconsIcon
                                  icon={CheckmarkCircle01Icon}
                                  size={14}
                                  weight="fill"
                                />
                              ),
                            },
                            error: {
                              label: actionFeedback.save.label ?? "Save failed",
                              icon: (
                                <HugeiconsIcon
                                  icon={NineCircleIcon}
                                  size={14}
                                  weight="fill"
                                />
                              ),
                            },
                            info: {
                              label: actionFeedback.save.label ?? "No changes",
                              icon: (
                                <HugeiconsIcon
                                  icon={FloppyDiskIcon}
                                  size={14}
                                />
                              ),
                            },
                          }}
                          shouldReduceMotion={shouldReduceMotion}
                          size="sm"
                          minWidthClassName="min-w-[102px]"
                          onClick={() => void handleSave()}
                          disabled={updateTask.isPending}
                          title={`Save changes (${saveShortcutLabel})`}
                        />
                      ) : null}
                    </AnimatePresence>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </div>

          {/* ── Row 2: Title (prominent) ────────────────────── */}
          <motion.div
            key={titleErrorVersion}
            className={cn(
              "rounded-[calc(var(--radius)+2px)] transition-[background-color,box-shadow] duration-200",
              titleHasError && "bg-destructive/5 ring-1 ring-destructive/35"
            )}
            animate={
              titleHasError && !shouldReduceMotion
                ? { x: MOTION.shake }
                : { x: 0 }
            }
            transition={
              titleHasError && !shouldReduceMotion
                ? MOTION.shakeTransition
                : MOTION.feedbackTransition
            }
          >
            <Input
              value={draft.title}
              onChange={(event) => {
                if (titleHasError) {
                  clearTitleError();
                }
                setDraft((current) =>
                  current
                    ? { ...current, title: event.target.value }
                    : current
                );
              }}
              placeholder="Untitled task"
              className={cn(
                "h-auto border-transparent bg-transparent px-0 py-0 text-xl font-semibold tracking-[-0.02em] shadow-none focus-visible:border-transparent focus-visible:ring-0",
                titleHasError &&
                  "text-destructive placeholder:text-destructive/70"
              )}
            />
          </motion.div>

          {/* ── Row 3: Metadata controls ────────────────────── */}
          <div className="flex flex-wrap items-center gap-1.5">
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
                  className={cn(toolbarControlClassName, "max-w-[132px]")}
                >
                  <ToolbarPropertyValue
                    icon={<HugeiconsIcon icon={CircleIcon} size={12} />}
                    value={statusStyle?.label ?? "Backlog"}
                    valueClassName={statusStyle?.className}
                  />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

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
                  className={cn(toolbarControlClassName, "max-w-[132px]")}
                >
                  <ToolbarPropertyValue
                    icon={<HugeiconsIcon icon={BarChartIcon} size={12} />}
                    value={priorityStyle?.label ?? "No priority"}
                    valueClassName={
                      priorityStyle?.className ?? "text-foreground"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITY_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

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
                    ? task.assigneeAvatarUrl
                    : null
                }
                errorMessage={
                  teamMembersError ? teamMembersErrorMessage : undefined
                }
                size="toolbar"
                triggerClassName={cn(toolbarControlClassName, "max-w-[180px]")}
              />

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
                displayFormat="MMM d"
                placeholder="No date"
                className={cn(
                  toolbarControlClassName,
                  "max-w-[108px] justify-start gap-1.5 px-1.5 py-1 text-[11px] font-medium text-foreground [&>svg]:h-3.5 [&>svg]:w-3.5"
                )}
              />

              <AnimatePresence initial={false}>
                {hasChanges ? (
                  <motion.div
                    initial={
                      shouldReduceMotion
                        ? { opacity: 1 }
                        : { opacity: 0, scale: 0.96, y: 2 }
                    }
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={
                      shouldReduceMotion
                        ? { opacity: 0 }
                        : { opacity: 0, scale: 0.96, y: -2 }
                    }
                    transition={MOTION.spring}
                  >
                    <Badge
                      variant="outline"
                      className="border-warning/30 bg-warning/10 text-warning"
                    >
                      Unsaved changes
                    </Badge>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </div>
      </motion.header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-28 pt-3">
        {/* ── Task content ──────────────────────────── */}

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
            className="flex min-h-full w-full max-w-[48rem] min-w-0 flex-1 flex-col"
          >
            <motion.section
              initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                ...MOTION.transition,
                delay: shouldReduceMotion ? 0 : TIMING.contentEnter / 1000,
              }}
              className="flex min-h-full flex-1 flex-col"
            >
              <LinearDescriptionEditor
                value={draft.description}
                onChange={(description) =>
                  setDraft((current) =>
                    current ? { ...current, description } : current
                  )
                }
              />
            </motion.section>
          </motion.div>
      </div>

      {/* ── Bottom: AI Chat Bar ─────────────────────────────── */}
      {(isLinear || isJira) && (
        <TaskDetailAiBar
          taskId={taskId}
          providerType={task.providerType}
          onOpenSettings={onOpenSettings}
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
  { label: "Heading 2", hint: "##", format: "h2" },
  { label: "Heading 3", hint: "###", format: "h3" },
  { label: "Bulleted list", hint: "•", format: "bullet" },
  { label: "Numbered list", hint: "1.", format: "numbered" },
  { label: "Checklist", hint: "☐", format: "checklist" },
  { label: "Quote", hint: ">", format: "quote" },
  { label: "Code", hint: "</>", format: "code" },
  { label: "Divider", hint: "—", format: "divider" },
];

function LinearDescriptionEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [showSelectionToolbar, setShowSelectionToolbar] = useState(false);
  const [showSlashMenu, setShowSlashMenu] = useState(false);

  useLayoutEffect(() => {
    const editor = editorRef.current;
    if (!editor || isEditing) return;
    editor.innerHTML = markdownToEditorHtml(value);
  }, [isEditing, value]);

  useEffect(() => {
    const updateSelectionToolbar = () => {
      const selection = window.getSelection();
      const selectedNode = selection?.anchorNode;
      setShowSelectionToolbar(
        Boolean(
          isEditing &&
            selection &&
            !selection.isCollapsed &&
            selectedNode &&
            editorRef.current?.contains(selectedNode)
        )
      );
    };

    document.addEventListener("selectionchange", updateSelectionToolbar);
    return () => document.removeEventListener("selectionchange", updateSelectionToolbar);
  }, [isEditing]);

  const focusEditor = useCallback(() => {
    setIsEditing(true);
    window.requestAnimationFrame(() => editorRef.current?.focus());
  }, []);

  const emitChange = useCallback(() => {
    const editor = editorRef.current;
    if (editor) onChange(editorHtmlToMarkdown(editor));
  }, [onChange]);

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
              '<input type="checkbox" contenteditable="false" aria-label="Complete item" /> '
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
        range.setStart(range.startContainer, Math.max(0, range.startOffset - 1));
        range.deleteContents();
      }
    }
    runFormat(format);
  };

  const empty = !value.trim();

  return (
    <div className="group relative flex min-h-full flex-1 flex-col">
      {isEditing && showSelectionToolbar ? (
        <div className="absolute left-1/2 top-0 z-30 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border border-border bg-popover p-1 shadow-xl">
          {[
            ["B", "bold", "Bold (⌘B)"],
            ["I", "italic", "Italic (⌘I)"],
            ["U", "underline", "Underline (⌘U)"],
            ["S", "strikeThrough", "Strikethrough"],
            ["</>", "code", "Inline code (⌘E)"],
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

      {isEditing && showSlashMenu ? (
        <div className="absolute left-0 top-8 z-30 w-60 overflow-hidden rounded-lg border border-border bg-popover p-1 shadow-xl">
          <p className="px-2 py-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Format
          </p>
          {DESCRIPTION_COMMANDS.map((command) => (
            <button
              key={command.format}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => chooseSlashCommand(command.format)}
              className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm text-foreground transition-colors hover:bg-muted"
            >
              <span>{command.label}</span>
              <span className="text-xs text-muted-foreground">{command.hint}</span>
            </button>
          ))}
        </div>
      ) : null}

      {isEditing ? (
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Task description"
          onInput={emitChange}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            setShowSlashMenu(false);
            setShowSelectionToolbar(false);
            setIsEditing(false);
            emitChange();
          }}
          onClick={(event) => {
            const checkbox = (event.target as HTMLElement).closest(
              'input[type="checkbox"]'
            );
            if (checkbox) emitChange();
          }}
          data-placeholder="Add description..."
          className="task-description-editor min-h-full flex-1 cursor-text rounded-md px-2 py-1 text-[15px] leading-7 text-foreground outline-none transition-colors focus:bg-muted/[0.08]"
        />
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={focusEditor}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              focusEditor();
            }
          }}
          className="task-description-document min-h-full flex-1 cursor-text rounded-md px-2 py-1 text-[15px] leading-7 text-foreground transition-colors hover:bg-muted/[0.08] focus:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          {empty ? (
            <span className="text-muted-foreground/65">Add description...</span>
          ) : (
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                img: ({ src, alt }) => <ProxiedImage src={src} alt={alt ?? ""} />,
                a: ({ href, children }) => (
                  <a
                    href={href}
                    onClick={(event) => {
                      event.stopPropagation();
                      event.preventDefault();
                      if (href) window.open(href, "_blank");
                    }}
                  >
                    {children}
                  </a>
                ),
              }}
            >
              {value}
            </ReactMarkdown>
          )}
        </div>
      )}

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
      blocks.push(`<pre data-language="${escapeHtml(language)}"><code>${escapeHtml(code.join("\n"))}</code></pre>`);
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
      blocks.push(`<blockquote><p>${markdownInlineToHtml(quote[1])}</p></blockquote>`);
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
      blocks.push(`<${ordered ? "ol" : "ul"}>${items.join("")}</${ordered ? "ol" : "ul"}>`);
      continue;
    }

    blocks.push(line ? `<p>${markdownInlineToHtml(line)}</p>` : "<p><br /></p>");
    index += 1;
  }

  return blocks.join("");
}

function markdownInlineToHtml(value: string): string {
  return escapeHtml(value)
    .replace(/!\[([^\]]*)\]\(([^\s)]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, '<img src="$2" alt="$1" />')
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
          const checkbox = item.querySelector('input[type="checkbox"]') as HTMLInputElement | null;
          const content = editorInlineToMarkdown(item).replace(/^\s+/, "").trim();
          return checkbox ? `- [${checkbox.checked ? "x" : " "}] ${content}` : `- ${content}`;
        })
        .join("\n");
    case "OL":
      return Array.from(node.children)
        .filter((child) => child.tagName === "LI")
        .map((item, index) => `${index + 1}. ${editorInlineToMarkdown(item).trim()}`)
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

  const content = Array.from(node.childNodes).map(editorInlineToMarkdown).join("");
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

const toolbarControlClassName =
  "group h-7 w-auto rounded-[calc(var(--radius)*0.75)] border-transparent bg-muted/35 px-0 py-0 text-left text-foreground outline-none transition-[background-color,border-color,box-shadow] duration-150 hover:bg-muted/55 focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50 data-[state=open]:bg-muted/55 [&>svg:last-child]:hidden";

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
        title={feedback.detail ?? title}
        className={cn(
          "transition-[background-color,border-color,color,box-shadow] duration-200",
          className,
          feedback.phase === "pending" && "cursor-wait",
          getActionButtonToneClassName(feedback.phase, variant)
        )}
      >
        <span className={cn("relative grid items-center", minWidthClassName)}>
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
              <span>{presentation.label}</span>
            </motion.span>
          </AnimatePresence>
        </span>
      </Button>
    </motion.div>
  );
}

function ToolbarPropertyValue({
  icon,
  value,
  valueClassName,
}: {
  icon: ReactNode;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-1.5 px-1.5 py-1">
      <span className="flex h-4 w-4 shrink-0 items-center justify-center text-muted-foreground">
        {icon}
      </span>
      <span
        className={cn(
          "truncate text-[11px] font-medium text-foreground",
          valueClassName
        )}
      >
        {value}
      </span>
    </div>
  );
}

const LINEAR_UPLOADS_PREFIX = "https://uploads.linear.app/";

function ProxiedImage({ src, alt }: { src?: string; alt: string }) {
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const needsProxy = src?.startsWith(LINEAR_UPLOADS_PREFIX) ?? false;

  useEffect(() => {
    if (!src) return;
    if (!needsProxy) {
      setResolvedSrc(src);
      return;
    }

    let cancelled = false;
    window.collabute.linear
      .proxyImage(src)
      .then((dataUrl) => {
        if (cancelled) return;
        if (dataUrl) setResolvedSrc(dataUrl);
        else setFailed(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [src, needsProxy]);

  if (failed || !resolvedSrc) return null;

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      loading="lazy"
      className="max-w-full rounded-md"
      onError={() => setFailed(true)}
      onClick={(e) => {
        e.stopPropagation();
        if (src) window.open(src, "_blank");
      }}
    />
  );
}
