import { ChatCardMeta } from "@renderer/features/chat/components/chat-card";
import { ActionStateCard } from "./action-card-states";

export const EMAIL_HEADER = { provider: "gmail", verb: "Send email", target: "Email" };

interface EmailSuccessCardProps {
  subject?: string;
  to?: string[];
}

export function EmailSuccessCard({ subject, to = [] }: EmailSuccessCardProps) {
  const recipients = to.length > 0 ? to.join(", ") : "recipients";

  return (
    <ActionStateCard
      header={EMAIL_HEADER}
      state="succeeded"
      title={subject ?? "Email"}
      message="Email sent"
    >
      <ChatCardMeta className="mt-0.5">To: {recipients}</ChatCardMeta>
    </ActionStateCard>
  );
}
