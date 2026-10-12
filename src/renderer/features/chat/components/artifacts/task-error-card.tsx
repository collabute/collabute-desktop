import { t } from "@renderer/lib/i18n";
import { Link01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Button } from "@renderer/components/ui/button";
import type { TaskErrorKind } from "@renderer/features/tasks/lib/task-error-parse";
import { ActionStateCard, type ActionHeaderInfo } from "./action-card-states";

interface TaskErrorCardProps {
  kind: TaskErrorKind;
  message?: string;
  taskIdentifier?: string;
  userEmail?: string;
  header?: ActionHeaderInfo;
  onConnectLinear?: () => void;
}

const ERROR_CONFIG: Record<
  TaskErrorKind,
  { title: string; showConnectButton: boolean }
> = {
  not_connected: {
    title: t("Reconnect Linear to continue"),
    showConnectButton: true,
  },
  default_team_missing: {
    title: t("Set a default Linear team"),
    showConnectButton: false,
  },
  task_not_found: { title: t("Task not found"), showConnectButton: false },
  user_not_found: { title: t("Cannot assign task"), showConnectButton: false },
  validation: { title: t("Review the task details"), showConnectButton: false },
  partial_failure: {
    title: t("Some tasks need attention"),
    showConnectButton: false,
  },
  expired: { title: t("Action expired"), showConnectButton: false },
  generic: { title: t("Something went wrong"), showConnectButton: false },
};

export function TaskErrorCard({
  kind,
  message,
  taskIdentifier,
  userEmail,
  header = { provider: "linear", verb: t("Task"), target: "Linear" },
  onConnectLinear,
}: TaskErrorCardProps) {
  const config = ERROR_CONFIG[kind];

  const getBody = (): string => {
    if (message) return message;
    switch (kind) {
      case "not_connected":
        return t("Linear workspace not connected.");
      case "default_team_missing":
        return t(
          "Choose a default Linear team in Settings > Connectors before retrying."
        );
      case "task_not_found":
        return taskIdentifier
          ? t("Could not find task “{task}” in Linear.", {
              task: taskIdentifier,
            })
          : t("Could not find the task in Linear.");
      case "user_not_found":
        return userEmail
          ? t("User {email} is not a member of your Linear workspace.", {
              email: userEmail,
            })
          : t("The specified user is not in your Linear workspace.");
      case "validation":
        return t(
          "One or more fields need to be corrected before the action can run."
        );
      case "partial_failure":
        return t(
          "Some items succeeded and some failed. Review the failed rows and retry only those."
        );
      case "expired":
        return t("This action has expired. Please try again.");
      default:
        return t("An error occurred. Please try again.");
    }
  };

  return (
    <ActionStateCard
      header={header}
      state="failed"
      title={config.title}
      message={getBody()}
      actions={
        config.showConnectButton && onConnectLinear ? (
          <Button size="sm" className="h-[30px] px-3" onClick={onConnectLinear}>
            <HugeiconsIcon icon={Link01Icon} />
            {t("Connect Linear")}
          </Button>
        ) : null
      }
    />
  );
}
