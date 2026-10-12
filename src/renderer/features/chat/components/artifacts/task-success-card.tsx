import { getIntlLocale, t } from "@renderer/lib/i18n";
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
  return date.toLocaleDateString(getIntlLocale(), {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function actionVerb(
  action: "create" | "update" | "assign",
  noun: "issue" | "task"
): string {
  const issue = noun === "issue";
  switch (action) {
    case "create":
      return issue ? t("Create issue") : t("Create task");
    case "update":
      return issue ? t("Update issue") : t("Update task");
    default:
      return issue ? t("Assign issue") : t("Assign task");
  }
}

function bulkCreateVerb(count: number, noun: "issue" | "task"): string {
  if (noun === "issue") {
    return count === 1
      ? t("Create 1 issue")
      : t("Create {count} issues", { count });
  }
  return count === 1
    ? t("Create 1 task")
    : t("Create {count} tasks", { count });
}

function singleMessage(
  action: "create" | "update" | "assign",
  key: string | undefined,
  provider: string | null
): string {
  if (action === "update")
    return key ? t("Updated {key}", { key }) : t("Updated");
  if (action === "assign")
    return key ? t("Assigned {key}", { key }) : t("Assigned");
  if (key && provider)
    return t("Created {key} in {provider}", { key, provider });
  if (key) return t("Created {key}", { key });
  if (provider) return t("Created in {provider}", { provider });
  return t("Created");
}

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
  const viewLabel = taskProvider.name
    ? t("View in {provider}", { provider: taskProvider.name })
    : t("View task");
  const isBulk = tasks && tasks.length > 0;
  const isPartialSuccess = isBulk && failed > 0;
  const successTasks = tasks?.filter((item) => item.success && item.task) ?? [];
  const failedTasks = tasks?.filter((item) => !item.success) ?? [];
  const failedTitles = failedTasks
    .map((item) => item.title ?? "Task")
    .filter(Boolean);

  if (isBulk) {
    const firstUrl = successTasks.find((item) => item.task?.url)?.task?.url;
    return (
      <ActionStateCard
        header={
          header ??
          providerHeader(bulkCreateVerb(tasks!.length, taskProvider.noun))
        }
        state="succeeded"
        message={
          isPartialSuccess
            ? t("{created} of {total} tasks created", {
                created,
                total: created + failed,
              })
            : successTasks.length === 1
              ? t("1 task created")
              : t("{count} tasks created", { count: successTasks.length })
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
                {t("Retry failed")}
              </Button>
            ) : null}
          </>
        }
      >
        <ChatCardRows className="mb-[-14px] mt-0 border-t-0">
          {tasks!.map((item, index) => (
            <ChatCardRow
              key={`${item.task?.key ?? item.title ?? "task"}-${index}`}
            >
              <HugeiconsIcon
                icon={item.success ? Tick02Icon : AlertCircleIcon}
                aria-hidden="true"
                className={cn(
                  "size-4 shrink-0",
                  item.success ? "text-success" : "text-destructive"
                )}
              />
              {item.task?.key ? (
                <span className="shrink-0 font-mono text-xs text-muted-foreground">
                  {item.task.key}
                </span>
              ) : null}
              <span
                dir="auto"
                className="min-w-0 flex-1 truncate text-foreground"
              >
                {item.task?.title ?? item.title ?? t("Task")}
              </span>
              {item.error ? (
                <span
                  dir="auto"
                  className="min-w-0 max-w-[45%] truncate text-xs text-destructive"
                >
                  {item.error}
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
    if (due) meta.push(t("Due {date}", { date: due }));
    if (task.assignee) meta.push(task.assignee);

    return (
      <ActionStateCard
        header={header ?? providerHeader(actionVerb(action, taskProvider.noun))}
        state="succeeded"
        title={task.title ?? t("Task")}
        message={singleMessage(action, task.key, taskProvider.name)}
        detail={subtitle}
        actions={
          task.url ? (
            <ChatCardLink href={task.url}>{viewLabel}</ChatCardLink>
          ) : null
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
