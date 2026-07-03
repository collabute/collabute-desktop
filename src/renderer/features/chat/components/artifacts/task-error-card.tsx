import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Cancel01Icon, Link01Icon } from "@hugeicons/core-free-icons";
import { motion } from "framer-motion";
import { Card, CardContent } from "@renderer/components/ui/card";
import { Button } from "@renderer/components/ui/button";
import type { TaskErrorKind } from "@renderer/features/tasks/lib/task-error-parse";

interface TaskErrorCardProps {
  kind: TaskErrorKind;
  message?: string;
  taskIdentifier?: string;
  userEmail?: string;
  onConnectLinear?: () => void;
}

const ERROR_CONFIG: Record<
  TaskErrorKind,
  { title: string; showConnectButton: boolean }
> = {
  not_connected: { title: "Reconnect Linear to continue", showConnectButton: true },
  default_team_missing: { title: "Set a default Linear team", showConnectButton: false },
  task_not_found: { title: "Task not found", showConnectButton: false },
  user_not_found: { title: "Cannot assign task", showConnectButton: false },
  validation: { title: "Review the task details", showConnectButton: false },
  partial_failure: { title: "Some tasks need attention", showConnectButton: false },
  expired: { title: "Action expired", showConnectButton: false },
  generic: { title: "Something went wrong", showConnectButton: false },
};

export function TaskErrorCard({
  kind,
  message,
  taskIdentifier,
  userEmail,
  onConnectLinear,
}: TaskErrorCardProps) {
  const config = ERROR_CONFIG[kind];

  const getBody = (): string => {
    if (message) return message;
    switch (kind) {
      case "not_connected":
        return "Linear workspace not connected.";
      case "default_team_missing":
        return "Choose a default Linear team in Settings > Integrations before retrying.";
      case "task_not_found":
        return taskIdentifier
          ? `Could not find task "${taskIdentifier}" in Linear.`
          : "Could not find the task in Linear.";
      case "user_not_found":
        return userEmail
          ? `User "${userEmail}" is not a member of your Linear workspace.`
          : "The specified user is not in your Linear workspace.";
      case "validation":
        return "One or more fields need to be corrected before the action can run.";
      case "partial_failure":
        return "Some items succeeded and some failed. Review the failed rows and retry only those.";
      case "expired":
        return "This action has expired. Please try again.";
      default:
        return "An error occurred. Please try again.";
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="border-destructive/30 bg-destructive/10 border py-0 overflow-hidden">
        <CardContent className="p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-destructive">
            <HugeiconsIcon icon={Cancel01Icon} className="shrink-0 transition-colors" />
            <span>{config.title}</span>
          </div>
          <p className="text-sm text-muted-foreground">{getBody()}</p>
          {config.showConnectButton && onConnectLinear && (
            <Button
              variant="outline"
              size="sm"
              onClick={onConnectLinear}
              className="border-destructive/50 bg-destructive/10 text-destructive"
            >
              <HugeiconsIcon icon={Link01Icon} />
              Connect Linear
            </Button>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
