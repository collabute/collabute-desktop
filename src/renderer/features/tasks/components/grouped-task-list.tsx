import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { ArrowDown01Icon, ArrowUp01Icon } from "@hugeicons/core-free-icons";
import type { ExternalTask, NormalizedTaskStatus } from "@shared/types";
import { cn } from "@renderer/lib/utils";
import { TASK_STATUS_LABELS } from "@renderer/features/tasks/lib/task-labels";
import { ExternalTaskCard } from "./external-task-card";

const STATUS_ORDER: NormalizedTaskStatus[] = [
  "IN_PROGRESS",
  "IN_REVIEW",
  "TODO",
  "BACKLOG",
  "DONE",
  "CANCELLED",
];

const STATUS_GROUP_CONFIG: Record<
  NormalizedTaskStatus,
  { label: string; dotColor: string }
> = {
  IN_PROGRESS: {
    label: TASK_STATUS_LABELS.IN_PROGRESS,
    dotColor: "bg-[var(--tone-sand)]",
  },
  IN_REVIEW: {
    label: TASK_STATUS_LABELS.IN_REVIEW,
    dotColor: "bg-[var(--tone-lilac)]",
  },
  TODO: { label: TASK_STATUS_LABELS.TODO, dotColor: "bg-[var(--tone-sky)]" },
  BACKLOG: {
    label: TASK_STATUS_LABELS.BACKLOG,
    dotColor: "bg-muted-foreground/60",
  },
  DONE: { label: TASK_STATUS_LABELS.DONE, dotColor: "bg-[var(--tone-mint)]" },
  CANCELLED: {
    label: TASK_STATUS_LABELS.CANCELLED,
    dotColor: "bg-[var(--tone-rose)]",
  },
};

interface GroupedTaskListProps {
  groupedTasks: Map<NormalizedTaskStatus, ExternalTask[]>;
  collapsedGroups: Set<NormalizedTaskStatus>;
  onToggleGroup: (status: NormalizedTaskStatus) => void;
  onSelectTask?: (taskId: string) => void;
  onSettingsClick?: (
    tab?:
      | "profile"
      | "integrations"
      | "mcp"
      | "team"
      | "refer"
      | "billing"
      | "organization"
      | "about"
  ) => void;
}

export function GroupedTaskList({
  groupedTasks,
  collapsedGroups,
  onToggleGroup,
  onSelectTask,
  onSettingsClick,
}: GroupedTaskListProps) {
  return (
    <div className="space-y-6">
      {STATUS_ORDER.map((status) => {
        const tasks = groupedTasks.get(status);
        if (!tasks?.length) return null;

        const config = STATUS_GROUP_CONFIG[status];
        const isCollapsed = collapsedGroups.has(status);

        return (
          <section key={status} aria-label={config.label}>
            <button
              type="button"
              onClick={() => onToggleGroup(status)}
              className="group mb-2.5 flex w-full cursor-pointer select-none items-center gap-2.5 px-1 pt-2 outline-none"
              aria-expanded={!isCollapsed}
            >
              <span
                className={cn(
                  "size-1.5 shrink-0 rounded-full",
                  config.dotColor
                )}
                aria-hidden="true"
              />
              <span className="text-eyebrow text-foreground">
                {config.label}
              </span>
              <span className="font-mono text-caption text-muted-foreground">
                {tasks.length}
              </span>
              <HugeiconsIcon
                icon={isCollapsed ? ArrowDown01Icon : ArrowUp01Icon}
                size={12}
                className="ms-auto text-muted-foreground transition-colors group-hover:text-foreground"
              />
            </button>
            {!isCollapsed ? (
              <div className="overflow-hidden rounded-[18px] border border-border bg-card">
                {tasks.map((task) => (
                  <ExternalTaskCard
                    key={task.id}
                    task={task}
                    onClick={() => onSelectTask?.(task.id)}
                    onSettingsClick={onSettingsClick}
                  />
                ))}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
