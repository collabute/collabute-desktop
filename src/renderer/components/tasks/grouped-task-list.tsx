import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { ArrowDown01Icon, ArrowUp01Icon } from "@hugeicons/core-free-icons";
import type { ExternalTask, NormalizedTaskStatus } from "../../../shared/types";
import { cn } from "../../lib/utils";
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
  { label: string; dotColor: string; textColor: string }
> = {
  IN_PROGRESS: {
    label: "In Progress",
    dotColor: "bg-amber-400",
    textColor: "text-amber-400",
  },
  IN_REVIEW: {
    label: "In Review",
    dotColor: "bg-purple-400",
    textColor: "text-purple-400",
  },
  TODO: {
    label: "To Do",
    dotColor: "bg-blue-400",
    textColor: "text-blue-400",
  },
  BACKLOG: {
    label: "Backlog",
    dotColor: "bg-muted-foreground",
    textColor: "text-muted-foreground",
  },
  DONE: {
    label: "Done",
    dotColor: "bg-green-400",
    textColor: "text-green-400",
  },
  CANCELLED: {
    label: "Cancelled",
    dotColor: "bg-red-400",
    textColor: "text-red-400",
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
    <>
      {STATUS_ORDER.map((status) => {
        const tasks = groupedTasks.get(status);
        if (!tasks?.length) return null;

        const config = STATUS_GROUP_CONFIG[status];
        const isCollapsed = collapsedGroups.has(status);

        return (
          <div key={status} className="space-y-2">
            <button
              type="button"
              onClick={() => onToggleGroup(status)}
              className="flex w-full items-center gap-2 pb-1 pt-3 cursor-pointer select-none"
              aria-expanded={!isCollapsed}
            >
              <span
                className={cn(
                  "h-2 w-2 shrink-0 rounded-full",
                  config.dotColor
                )}
              />
              <span
                className={cn(
                  "text-xs font-semibold uppercase tracking-wider",
                  config.textColor
                )}
              >
                {config.label}
              </span>
              <span className="text-[10px] text-muted-foreground">
                ({tasks.length})
              </span>
              <HugeiconsIcon
                icon={isCollapsed ? ArrowDown01Icon : ArrowUp01Icon}
                size={12}
                className="ml-auto text-muted-foreground"
              />
            </button>
            {!isCollapsed &&
              tasks.map((task) => (
                <ExternalTaskCard
                  key={task.id}
                  task={task}
                  onClick={() => onSelectTask?.(task.id)}
                  onSettingsClick={onSettingsClick}
                />
              ))}
          </div>
        );
      })}
    </>
  );
}
