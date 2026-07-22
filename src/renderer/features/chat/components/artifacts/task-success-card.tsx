import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CheckmarkCircle01Icon, SquareArrowUp01Icon } from "@hugeicons/core-free-icons";
import { motion } from "framer-motion";
import { cn } from "@renderer/lib/utils";
import { Card, CardContent } from "@renderer/components/ui/card";
import { Button } from "@renderer/components/ui/button";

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
  onRetryFailed?: (failedTitles: string[]) => void;
}

function formatDueDate(d?: string): string {
  if (!d) return "";
  try {
    const dte = new Date(d);
    return dte.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export function TaskSuccessCard({
  action,
  task,
  tasks,
  created = 0,
  failed = 0,
  subtitle,
  onRetryFailed,
}: TaskSuccessCardProps) {
  const isBulk = tasks && tasks.length > 0;
  const isPartialSuccess = isBulk && failed > 0;
  const successTasks = tasks?.filter((t) => t.success && t.task) ?? [];
  const failedTasks = tasks?.filter((t) => !t.success) ?? [];
  const failedTitles = failedTasks
    .map((t) => t.title ?? "Task")
    .filter(Boolean);

  const openLinear = (url: string) => {
    window.collabute.shell.openExternal(url);
  };

  if (isBulk) {
    return (
      <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
        <Card
          className={cn(
            "border py-0 overflow-hidden",
            isPartialSuccess
              ? "border-warning/30 bg-warning/10"
              : "border-success/30 bg-success/10"
          )}
        >
          <CardContent className="p-4 space-y-2">
            <div
              className={cn(
                "flex items-center gap-2 text-xs font-medium",
                isPartialSuccess ? "text-warning" : "text-success"
              )}
            >
              <HugeiconsIcon icon={CheckmarkCircle01Icon} className="shrink-0" />
              <span>
                {isPartialSuccess
                  ? `${created} of ${created + failed} tasks created`
                  : `${successTasks.length} task${successTasks.length !== 1 ? "s" : ""} created`}
              </span>
            </div>
            {subtitle && (
              <p className="text-xs text-muted-foreground">{subtitle}</p>
            )}
            <div className="space-y-1.5">
              {tasks!.map((t, i) => (
                <div
                  key={i}
                  className="flex items-center gap-2 text-xs text-foreground"
                >
                  {t.success ? (
                    <>
                      <span className="text-success shrink-0">✓</span>
                      <span className="truncate flex-1">
                        {t.task?.key && `${t.task.key}: `}
                        {t.task?.title ?? t.title ?? "Task"}
                      </span>
                      {t.task?.url && (
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => openLinear(t.task!.url!)}
                          className="shrink-0 h-6 px-1.5 text-success"
                        >
                          {t.task.key ?? "View"}
                          <HugeiconsIcon icon={SquareArrowUp01Icon} />
                        </Button>
                      )}
                    </>
                  ) : (
                    <>
                      <span className="text-destructive shrink-0">✗</span>
                      <span className="truncate flex-1">
                        {t.title ?? "Task"} {t.error && `- ${t.error}`}
                      </span>
                    </>
                  )}
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {successTasks.length > 0 &&
                successTasks.some((t) => t.task?.url) && (
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => openLinear(successTasks[0].task!.url!)}
                    className="text-success"
                  >
                    View in Linear
                    <HugeiconsIcon icon={SquareArrowUp01Icon} />
                  </Button>
                )}
              {isPartialSuccess && failedTitles.length > 0 && onRetryFailed && (
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => onRetryFailed(failedTitles)}
                  className="text-warning"
                >
                  Retry failed
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </motion.div>
    );
  }

  if (task) {
    const meta: string[] = [];
    const d = formatDueDate(task.dueDate);
    if (d) meta.push(`Due: ${d}`);
    if (task.assignee) meta.push(`Assigned: ${task.assignee}`);

    return (
      <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="border-success/30 bg-success/10 border py-0 overflow-hidden">
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-success">
              <HugeiconsIcon icon={CheckmarkCircle01Icon} className="shrink-0" />
              <span>
                {action === "create"
                  ? "Task created"
                  : action === "update"
                    ? "Task updated"
                    : "Task assigned"}
              </span>
            </div>
            {subtitle && (
              <p className="text-xs text-muted-foreground">{subtitle}</p>
            )}
            <div className="text-sm">
              <p className="font-medium text-foreground">
                {task.key && `${task.key}: `}
                {task.title ?? "Task"}
              </p>
              {meta.length > 0 && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  {meta.join("  │  ")}
                </p>
              )}
            </div>
            {task.url && (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => openLinear(task.url!)}
                className="text-success"
              >
                View in Linear
                <HugeiconsIcon icon={SquareArrowUp01Icon} />
              </Button>
            )}
          </CardContent>
        </Card>
      </motion.div>
    );
  }

  return null;
}
