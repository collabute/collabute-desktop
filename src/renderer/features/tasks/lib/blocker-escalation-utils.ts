import { t } from "@renderer/lib/i18n";

export interface CreatedTicketSummary {
  key: string;
  url?: string;
  title: string;
}

export function extractCreatedTicketFromConfirmResult(
  result: Record<string, unknown>,
  fallbackTitle: string
): CreatedTicketSummary {
  const task =
    result.task && typeof result.task === "object"
      ? (result.task as Record<string, unknown>)
      : null;

  return {
    key:
      (typeof task?.key === "string" && task.key) ||
      (typeof task?.externalKey === "string" && task.externalKey) ||
      "Ticket",
    url: typeof task?.url === "string" ? task.url : undefined,
    title: (typeof task?.title === "string" && task.title) || fallbackTitle,
  };
}

export function getBlockerEscalationProviderLabel(
  provider: "linear" | "jira" | undefined
): string {
  if (provider === "jira") return t("Jira issue");
  return t("Linear ticket");
}
