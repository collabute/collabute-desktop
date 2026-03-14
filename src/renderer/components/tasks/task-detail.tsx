import {
  ArrowSquareOutIcon,
  ArrowsClockwiseIcon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  FloppyDiskIcon,
  ListChecksIcon,
  UserIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type {
  ExternalTask,
  LinearTeamMember,
  NormalizedTaskPriority,
  NormalizedTaskStatus,
} from "../../../shared/types";
import {
  useExternalTask,
  useLinearTeamMembers,
  useUpdateExternalTask,
} from "../../hooks/use-external-task-queries";
import { toast } from "../../lib/toast";
import { cn } from "../../lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { DatePicker } from "../ui/date-picker";
import { Input } from "../ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";

interface TaskDetailProps {
  taskId: string;
}

type TaskDraft = {
  title: string;
  description: string;
  status: NormalizedTaskStatus;
  priority: NormalizedTaskPriority;
  assigneeExternalId: string | null;
  dueDate: string;
};

const STATUS_OPTIONS: Array<{
  value: NormalizedTaskStatus;
  label: string;
  className: string;
}> = [
  {
    value: "BACKLOG",
    label: "Backlog",
    className: "bg-muted/60 text-muted-foreground",
  },
  { value: "TODO", label: "To Do", className: "bg-blue-500/10 text-blue-400" },
  {
    value: "IN_PROGRESS",
    label: "In Progress",
    className: "bg-amber-500/10 text-amber-400",
  },
  {
    value: "IN_REVIEW",
    label: "In Review",
    className: "bg-purple-500/10 text-purple-400",
  },
  {
    value: "DONE",
    label: "Done",
    className: "bg-green-500/10 text-green-400",
  },
  {
    value: "CANCELLED",
    label: "Cancelled",
    className: "bg-red-500/10 text-red-400",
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

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function formatDate(date: string | null): string {
  if (!date) return "No date";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "No date";
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatDateTime(date: string | null): string {
  if (!date) return "—";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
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

export function TaskDetail({ taskId }: TaskDetailProps) {
  const {
    data: task,
    isLoading,
    isError,
    error,
    refetch,
  } = useExternalTask(taskId);
  const { data: teamMembers = [] } = useLinearTeamMembers();
  const updateTask = useUpdateExternalTask();
  const [draft, setDraft] = useState<TaskDraft | null>(null);
  const [draftTaskId, setDraftTaskId] = useState<string | null>(null);

  useEffect(() => {
    if (!task) return;
    if (draftTaskId === task.id) return;
    setDraft(createDraft(task));
    setDraftTaskId(task.id);
  }, [task, draftTaskId]);

  const hasChanges = Boolean(task && draft && draftHasChanges(task, draft));
  const statusStyle = useMemo(
    () => STATUS_OPTIONS.find((option) => option.value === task?.status),
    [task?.status]
  );
  const priorityStyle = useMemo(
    () => PRIORITY_OPTIONS.find((option) => option.value === task?.priority),
    [task?.priority]
  );

  const assigneeLabel = useMemo(() => {
    if (!task) return "Unassigned";
    if (task.assigneeName) return task.assigneeName;
    return "Unassigned";
  }, [task]);

  const handleOpenExternal = () => {
    if (!task?.externalUrl) return;
    void window.collabute.shell.openExternal(task.externalUrl);
  };

  const handleCopyKey = async () => {
    if (!task?.externalKey) return;
    await navigator.clipboard.writeText(task.externalKey);
    toast.success("Task key copied");
  };

  const handleReset = () => {
    if (!task) return;
    setDraft(createDraft(task));
  };

  const handleSave = async () => {
    if (!task || !draft) return;

    if (!draft.title.trim()) {
      toast.error("Title is required");
      return;
    }

    const updates = buildTaskUpdates(task, draft);

    if (Object.keys(updates).length === 0) {
      toast.message("No changes to save");
      return;
    }

    try {
      const updatedTask = await updateTask.mutateAsync({
        taskId: task.id,
        updates,
      });

      if (!updatedTask) {
        toast.error("Task update did not return a task");
        return;
      }

      setDraft(createDraft(updatedTask));
      toast.success("Task updated");
      void refetch();
    } catch (saveError) {
      toast.error(
        saveError instanceof Error ? saveError.message : "Failed to update task"
      );
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (!hasChanges || updateTask.isPending) return;
        void handleSave();
      }

      if (event.key === "Escape" && hasChanges) {
        event.preventDefault();
        handleReset();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hasChanges, updateTask.isPending, task, draft]);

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
            <ArrowsClockwiseIcon size={14} />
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
          <ArrowsClockwiseIcon size={16} className="animate-spin" />
          Loading task details...
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <header className="border-b border-border/80 px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyKey}
                className="text-[11px] font-mono text-primary tabular-nums transition-opacity hover:opacity-80"
              >
                {task.externalKey || "—"}
              </button>
              <Badge
                variant="outline"
                className={cn(
                  "border-transparent px-1.5 py-0 text-[10px]",
                  statusStyle?.className
                )}
              >
                {statusStyle?.label ?? "Backlog"}
              </Badge>
              <span
                className={cn(
                  "text-[11px]",
                  priorityStyle?.className ?? "text-muted-foreground"
                )}
              >
                {priorityStyle?.label ?? "No priority"}
              </span>
              {hasChanges ? (
                <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                  Unsaved changes
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <ClockIcon size={13} />
                Synced {formatDateTime(task.lastSyncedAt)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ListChecksIcon size={13} />
                {task.providerType}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => refetch()}
              disabled={updateTask.isPending}
            >
              <ArrowsClockwiseIcon size={14} />
              Refresh
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={handleOpenExternal}
            >
              <ArrowSquareOutIcon size={14} />
              Open in Linear
            </Button>
            {hasChanges ? (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-1.5"
                  onClick={handleReset}
                  disabled={updateTask.isPending}
                >
                  <XIcon size={14} />
                  Discard
                </Button>
                <Button
                  size="sm"
                  className="gap-1.5"
                  onClick={() => void handleSave()}
                  disabled={updateTask.isPending}
                >
                  {updateTask.isPending ? (
                    <ArrowsClockwiseIcon size={14} className="animate-spin" />
                  ) : (
                    <FloppyDiskIcon size={14} />
                  )}
                  Save
                </Button>
              </>
            ) : null}
          </div>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_300px]">
        <main className="min-h-0 overflow-y-auto px-5 py-5">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            <section className="rounded-2xl border border-border/70 bg-card/[0.36] p-5 shadow-[0_18px_50px_rgba(0,0,0,0.16)]">
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                    Title
                  </label>
                  <Input
                    value={draft.title}
                    onChange={(event) =>
                      setDraft((current) =>
                        current
                          ? { ...current, title: event.target.value }
                          : current
                      )
                    }
                    placeholder="Untitled task"
                    className="h-auto border-transparent bg-transparent px-0 py-0 text-3xl font-semibold tracking-[-0.03em] shadow-none focus-visible:border-transparent focus-visible:ring-0"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                  <div className="inline-flex items-center gap-2 rounded-full bg-muted/60 px-3 py-1.5">
                    {task.assigneeAvatarUrl && task.assigneeName ? (
                      <Avatar size="xs">
                        <AvatarImage src={task.assigneeAvatarUrl} />
                        <AvatarFallback>
                          {getInitials(task.assigneeName)}
                        </AvatarFallback>
                      </Avatar>
                    ) : (
                      <UserIcon size={14} />
                    )}
                    <span>{assigneeLabel}</span>
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-full bg-muted/60 px-3 py-1.5">
                    <CalendarIcon size={14} />
                    <span>{formatDate(task.dueDate)}</span>
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-border/70 bg-card/[0.32] p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Description
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Keep the task brief, specific, and ready to act on.
                  </p>
                </div>
              </div>
              <textarea
                value={draft.description}
                onChange={(event) =>
                  setDraft((current) =>
                    current
                      ? { ...current, description: event.target.value }
                      : current
                  )
                }
                placeholder="Add context, links, or acceptance details..."
                rows={12}
                className={cn(
                  "min-h-[260px] w-full resize-none rounded-xl border border-border/70 bg-background/60 px-4 py-3 text-sm leading-6 text-foreground outline-none transition-colors",
                  "placeholder:text-muted-foreground focus:border-ring focus:ring-1 focus:ring-ring"
                )}
              />
            </section>
          </div>
        </main>

        <aside className="min-h-0 overflow-y-auto border-l border-border/70 bg-card/[0.24] px-4 py-5">
          <div className="space-y-3">
            <SidebarSection title="Properties">
              <PropertyRow icon={<ListChecksIcon size={14} />} label="Status">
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
                  <SelectTrigger className="h-8 border-border/70 bg-background/70 text-left">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </PropertyRow>

              <PropertyRow icon={<CheckIcon size={14} />} label="Priority">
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
                  <SelectTrigger className="h-8 border-border/70 bg-background/70 text-left">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITY_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </PropertyRow>

              <PropertyRow icon={<UserIcon size={14} />} label="Assignee">
                <Select
                  value={draft.assigneeExternalId ?? "__unassigned__"}
                  onValueChange={(value) =>
                    setDraft((current) =>
                      current
                        ? {
                            ...current,
                            assigneeExternalId:
                              value === "__unassigned__" ? null : value,
                          }
                        : current
                    )
                  }
                >
                  <SelectTrigger className="h-8 border-border/70 bg-background/70 text-left">
                    <SelectValue placeholder="Unassigned" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__unassigned__">Unassigned</SelectItem>
                    {teamMembers.map((member) => (
                      <SelectItem
                        key={member.externalId ?? member.id}
                        value={member.externalId ?? member.id}
                      >
                        {formatMemberLabel(member)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </PropertyRow>

              <PropertyRow icon={<CalendarIcon size={14} />} label="Due date">
                <div className="space-y-2">
                  <DatePicker
                    value={draft.dueDate || undefined}
                    onChange={(value) =>
                      setDraft((current) =>
                        current ? { ...current, dueDate: value } : current
                      )
                    }
                    className="h-8 border-border/70 bg-background/70"
                  />
                  {draft.dueDate ? (
                    <Button
                      variant="ghost"
                      size="xs"
                      className="w-full justify-start"
                      onClick={() =>
                        setDraft((current) =>
                          current ? { ...current, dueDate: "" } : current
                        )
                      }
                    >
                      Clear date
                    </Button>
                  ) : null}
                </div>
              </PropertyRow>
            </SidebarSection>

            <SidebarSection title="Meta">
              <MetaRow label="Provider" value={task.providerType} />
              <MetaRow label="Created" value={formatDateTime(task.createdAt)} />
              <MetaRow
                label="Last synced"
                value={formatDateTime(task.lastSyncedAt)}
              />
              <MetaRow label="Task key" value={task.externalKey} mono />
            </SidebarSection>
          </div>
        </aside>
      </div>
    </div>
  );
}

function SidebarSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border/70 bg-background/40 p-3">
      <div className="mb-3 px-1 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
        {title}
      </div>
      <div className="space-y-1">{children}</div>
    </section>
  );
}

function PropertyRow({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-transparent px-1 py-1">
      <div className="mb-2 flex items-center gap-2 text-[11px] text-muted-foreground">
        <span className="text-foreground/70">{icon}</span>
        <span>{label}</span>
      </div>
      {children}
    </div>
  );
}

function MetaRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl px-1 py-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span
        className={cn(
          "text-xs text-foreground",
          mono && "font-mono tabular-nums text-[11px]"
        )}
      >
        {value}
      </span>
    </div>
  );
}

function formatMemberLabel(member: LinearTeamMember) {
  const name = member.displayName ?? member.name;
  return member.email ? `${name} (${member.email})` : name;
}
