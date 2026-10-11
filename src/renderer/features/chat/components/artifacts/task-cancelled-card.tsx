import { ActionStateCard, type ActionHeaderInfo } from "./action-card-states";

export function TaskCancelledCard({
  header = { provider: "linear", verb: "Task", target: "Linear" },
  title,
  message = "Task creation cancelled",
  detail = "No changes were made.",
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
