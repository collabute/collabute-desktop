import type { InboxNotification } from "@shared/types";

/**
 * The chat session behind a background job's inbox item: its full
 * transcript, which is the job's receipt.
 */
export function resolveJobChatSession(
  notification: Pick<InboxNotification, "actionUrl" | "metadata">
): string | null {
  const metadata = notification.metadata;
  if (
    metadata &&
    typeof metadata === "object" &&
    metadata.kind === "agent_job" &&
    typeof metadata.conversationId === "string"
  ) {
    return metadata.conversationId;
  }
  const match = notification.actionUrl?.match(/^\/chat\/(job_[^/?#]+)/);
  return match?.[1] ?? null;
}
