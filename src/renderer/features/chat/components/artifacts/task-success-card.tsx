import {
  AlertCircleIcon,
  CheckListIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";
import { Button } from "@renderer/components/ui/button";
import {
  ChatCardLink,
  ChatCardMeta,
  ChatCardRow,
  ChatCardRows,
} from "@renderer/features/chat/components/chat-card";
import { getTaskActionProvider } from "@renderer/features/tasks/lib/task-provider-display";
import { ActionStateCard, type ActionHeaderInfo } from "./action-card-states";

interface TaskInfo {
  key?: string;
  title?: string;
  url?: string;
  priority?: string;
  dueDate?: string;
  assignee?: string;
}

interface TaskSuccessCardProps {
  action: "create" | "update" | "assign";
  task?: TaskInfo;
  tasks?: Array<{
    success: boolean;
    task?: TaskInfo;
    title?: string;
    error?: string;
  }>;
  created?: number;
  failed?: number;
  subtitle?: string;
  header?: ActionHeaderInfo;
  /** The task provider written to; omitted on results from before it shipped */
  providerType?: string | null;
  onRetryFailed?: (failedTitles: string[]) => void;
}

function formatDueDate(d?: string): string {
  if (!d) return "";
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const ACTION_VERB = {
  create: "Create",
  update: "Update",
  assign: "Assign",
} as const;

export function TaskSuccessCard({
  action,
  task,
  tasks,
  created = 0,
  failed = 0,
  subtitle,
  header,
  providerType,
  onRetryFailed,
}: TaskSuccessCardProps) {
  const taskProvider = getTaskActionProvider(providerType);
  const providerHeader = (verb: string): ActionHeaderInfo => ({
    provider: taskProvider.logo,
    icon: CheckListIcon,
    verb,
    target: taskProvider.name ?? undefined,
  });
  const viewLabel = taskProvider.name ? `View in ${taskProvider.name}` : "View task";
  const isBulk = tasks && tasks.length > 0;
  const isPartialSuccess = isBulk && failed > 0;
  const successTasks = tasks?.filter((t) => t.success && t.task) ?? [];
  const failedTasks = tasks?.filter((t) => !t.success) ?? [];
  const failedTitles = failedTasks
    .map((t) => t.title ?? "Task")
    .filter(Boolean);

  if (isBulk) {
    const firstUrl = successTasks.find((t) => t.task?.url)?.task?.url;
    return (
      <ActionStateCard
        header={
          header ??
          providerHeader(
            `Create ${tasks!.length} ${taskProvider.noun}${tasks!.length === 1 ? "" : "s"}`
          )
        }
        state="succeeded"
        message={
          isPartialSuccess
            ? `${created} of ${created + failed} tasks created`
            : `${successTasks.length} task${successTasks.length !== 1 ? "s" : ""} created`
        }
        detail={subtitle}
        actions={
          <>
            {firstUrl ? (
              <ChatCardLink href={firstUrl}>{viewLabel}</ChatCardLink>
            ) : null}
            {isPartialSuccess && failedTitles.length > 0 && onRetryFailed ? (
              <Button
                variant="outline"
                size="sm"
                className="h-[30px] px-3"
                onClick={() => onRetryFailed(failedTitles)}
              >
                Retry failed
              </Button>
            ) : null}
          </>
        }
      >
        <ChatCardRows className="mb-[-14px] mt-0 border-t-0">
          {tasks!.map((t, index) => (
            <ChatCardRow key={`${t.task?.key ?? t.title ?? "task"}-${index}`}>
              <HugeiconsIcon
                icon={t.success ? Tick02Icon : AlertCircleIcon}
                aria-hidden="true"
                className={cn(
                  "size-4 shrink-0",
                  t.success ? "text-success" : "text-destructive"
                )}
              />
              {t.task?.key ? (
                <span className="shrink-0 font-mono text-xs text-muted-foreground">
                  {t.task.key}
                </span>
              ) : null}
              <span className="min-w-0 flex-1 truncate text-foreground">
                {t.task?.title ?? t.title ?? "Task"}
              </span>
              {t.error ? (
                <span className="min-w-0 max-w-[45%] truncate text-xs text-destructive">
                  {t.error}
                </span>
              ) : null}
            </ChatCardRow>
          ))}
        </ChatCardRows>
      </ActionStateCard>
    );
  }

  if (task) {
    const meta: string[] = [];
    const due = formatDueDate(task.dueDate);
    if (due) meta.push(`Due ${due}`);
    if (task.assignee) meta.push(task.assignee);

    return (
      <ActionStateCard
        header={
          header ?? providerHeader(`${ACTION_VERB[action]} ${taskProvider.noun}`)
        }
        state="succeeded"
        title={task.title ?? "Task"}
        message={
          action === "create"
            ? `Created${task.key ? ` ${task.key}` : ""}${taskProvider.name ? ` in ${taskProvider.name}` : ""}`
            : action === "update"
              ? `Updated${task.key ? ` ${task.key}` : ""}`
              : `Assigned${task.key ? ` ${task.key}` : ""}`
        }
        detail={subtitle}
        actions={
          task.url ? <ChatCardLink href={task.url}>{viewLabel}</ChatCardLink> : null
        }
      >
        {meta.length > 0 ? (
          <ChatCardMeta className="mt-0.5">{meta.join(" · ")}</ChatCardMeta>
        ) : null}
      </ActionStateCard>
    );
  }

  return null;
}
