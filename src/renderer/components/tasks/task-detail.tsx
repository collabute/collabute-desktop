import {
  ArrowSquareOutIcon,
  ArrowsClockwiseIcon,
  CalendarIcon,
  ClipboardTextIcon,
  ClockIcon,
  ListChecksIcon,
  UserIcon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import { useExternalTask } from "../../hooks/use-external-task-queries";
import { cn } from "../../lib/utils";
import { toast } from "../../lib/toast";

interface TaskDetailProps {
  taskId: string;
}

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  BACKLOG: { label: "Backlog", className: "bg-muted/60 text-muted-foreground" },
  TODO: { label: "To Do", className: "bg-blue-500/10 text-blue-400" },
  IN_PROGRESS: {
    label: "In Progress",
    className: "bg-amber-500/10 text-amber-400",
  },
  IN_REVIEW: {
    label: "In Review",
    className: "bg-purple-500/10 text-purple-400",
  },
  DONE: { label: "Done", className: "bg-green-500/10 text-green-400" },
  CANCELLED: { label: "Cancelled", className: "bg-red-500/10 text-red-400" },
};

const PRIORITY_STYLES: Record<string, { label: string; className: string }> = {
  URGENT: { label: "Urgent", className: "text-red-400" },
  HIGH: { label: "High", className: "text-orange-400" },
  MEDIUM: { label: "Medium", className: "text-amber-400" },
  LOW: { label: "Low", className: "text-green-400" },
  NONE: { label: "None", className: "text-muted-foreground" },
};

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function formatDate(date: string | null): string {
  if (!date) return "—";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "—";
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

export function TaskDetail({ taskId }: TaskDetailProps) {
  const {
    data: task,
    isLoading,
    isError,
    error,
    refetch,
  } = useExternalTask(taskId);

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <ArrowsClockwiseIcon size={16} className="animate-spin" />
          Loading task details...
        </div>
      </div>
    );
  }

  if (isError || !task) {
    return (
      <div className="flex h-full items-center justify-center px-4">
        <div className="max-w-md rounded-lg border border-border bg-card/50 p-4 text-center">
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

  const statusStyle = STATUS_STYLES[task.status] ?? STATUS_STYLES.BACKLOG;
  const priorityStyle = PRIORITY_STYLES[task.priority] ?? PRIORITY_STYLES.NONE;
  const description = task.description?.trim();

  const handleOpenExternal = () => {
    if (!task.externalUrl) return;
    void window.collabute.shell.openExternal(task.externalUrl);
  };

  const handleCopyKey = async () => {
    await navigator.clipboard.writeText(task.externalKey);
    toast.success("Task key copied");
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="border-b border-border px-2 py-2">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-primary tabular-nums">
                {task.externalKey || "—"}
              </span>
              <Badge
                variant="outline"
                className={cn("text-[10px] px-1.5 py-0", statusStyle.className)}
              >
                {statusStyle.label}
              </Badge>
              <span
                className={cn(
                  "text-[10px] whitespace-nowrap",
                  priorityStyle.className
                )}
              >
                {priorityStyle.label}
              </span>
            </div>
            <h1 className="mt-2 truncate text-base font-medium text-foreground">
              {task.title || "Untitled task"}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={handleCopyKey}
            >
              <ClipboardTextIcon size={14} />
              Copy key
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={handleOpenExternal}
            >
              <ArrowSquareOutIcon size={14} />
              Open
            </Button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-4">
        <div className="space-y-4">
          <section className="rounded-lg border border-border bg-card/40 p-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Details
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3">
              <DetailItem
                icon={<UserIcon size={13} />}
                label="Assignee"
                value={
                  task.assigneeName ? (
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      {task.assigneeAvatarUrl ? (
                        <Avatar size="xs" className="shrink-0">
                          <AvatarImage src={task.assigneeAvatarUrl} />
                          <AvatarFallback className="text-[9px]">
                            {getInitials(task.assigneeName)}
                          </AvatarFallback>
                        </Avatar>
                      ) : null}
                      <span className="truncate">{task.assigneeName}</span>
                    </span>
                  ) : (
                    "Unassigned"
                  )
                }
              />
              <DetailItem
                icon={<CalendarIcon size={13} />}
                label="Due date"
                value={formatDate(task.dueDate)}
              />
              <DetailItem
                icon={<ClockIcon size={13} />}
                label="Last synced"
                value={formatDateTime(task.lastSyncedAt)}
              />
              <DetailItem
                icon={<ListChecksIcon size={13} />}
                label="Provider"
                value={task.providerType}
              />
            </div>
          </section>

          <section className="rounded-lg border border-border bg-card/40 p-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Description
            </h2>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
              {description || "No description provided."}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

function DetailItem({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <div className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center">{icon}</span>
        <span>{label}</span>
      </div>
      <div className="mt-1 text-sm text-foreground min-w-0 truncate">
        {value}
      </div>
    </div>
  );
}
