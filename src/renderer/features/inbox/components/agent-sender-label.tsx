import { t } from "@renderer/lib/i18n";
import { getAgentMessageSenderLabel } from "@shared/agent-message";
import type { InboxNotification } from "@shared/types";

/**
 * "From {agent}", with the agent's label in its own `<bdi>` so a label in the
 * other text direction can't reorder the words around it.
 */
export function AgentSenderLabel({
  notification,
}: {
  notification: Pick<InboxNotification, "metadata" | "sourceId">;
}) {
  const [before = "", ...after] = t("From {agent}").split("{agent}");
  return (
    <span>
      {before}
      <bdi>{getAgentMessageSenderLabel(notification)}</bdi>
      {after.join("")}
    </span>
  );
}
