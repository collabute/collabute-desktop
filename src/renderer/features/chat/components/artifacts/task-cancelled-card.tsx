import { t } from "@renderer/lib/i18n";
import { ActionStateCard, type ActionHeaderInfo } from "./action-card-states";

export function TaskCancelledCard({
  header = { provider: "linear", verb: t("Task"), target: "Linear" },
  title,
  message = t("Task creation cancelled"),
  detail = t("No changes were made."),
}: {
  header?: ActionHeaderInfo;
  title?: string;
  message?: string;
  detail?: string;
}) {
  return (
    <ActionStateCard
      header={header}
      state="cancelled"
      title={title}
      message={message}
      detail={detail}
    />
  );
}
