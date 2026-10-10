import { AlertCircleIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";
import {
  ChatCardRow,
  ChatCardRows,
  ChatSpinner,
} from "@renderer/features/chat/components/chat-card";
import {
  ActionStateCard,
  type ActionHeaderInfo,
} from "./action-card-states";

interface TaskExecutionProgressProps {
  message: string;
  header?: ActionHeaderInfo;
  title?: string;
  progress?: { current: number; total: number };
  taskStatuses?: Array<{
    title: string;
    status: "pending" | "success" | "failed";
  }>;
}

const DEFAULT_HEADER: ActionHeaderInfo = {
  provider: "linear",
  verb: "Working",
  target: "Linear",
};

export function TaskExecutionProgress({
  message,
  header = DEFAULT_HEADER,
  title,
  progress,
  taskStatuses,
}: TaskExecutionProgressProps) {
  const detail = progress
    ? `${progress.current} of ${progress.total} done`
    : undefined;

  return (
    <ActionStateCard
      header={header}
      state="executing"
      title={title}
      message={message}
      detail={detail}
    >
      {taskStatuses && taskStatuses.length > 0 ? (
        <ChatCardRows className="mb-[-14px]">
          {taskStatuses.map((task, index) => (
            <ChatCardRow key={`${task.title}-${index}`}>
              {task.status === "pending" ? (
                <ChatSpinner className="size-3.5" />
              ) : (
                <HugeiconsIcon
                  icon={task.status === "success" ? Tick02Icon : AlertCircleIcon}
                  aria-hidden="true"
                  className={cn(
                    "size-4 shrink-0",
                    task.status === "success" ? "text-success" : "text-destructive"
                  )}
                />
              )}
              <span className="min-w-0 truncate text-foreground">{task.title}</span>
            </ChatCardRow>
          ))}
        </ChatCardRows>
      ) : null}
    </ActionStateCard>
  );
}
