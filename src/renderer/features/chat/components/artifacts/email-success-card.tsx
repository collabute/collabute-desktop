import { t } from "@renderer/lib/i18n";
import { ChatCardMeta } from "@renderer/features/chat/components/chat-card";
import { ActionStateCard } from "./action-card-states";

export const EMAIL_HEADER = {
  provider: "gmail",
  verb: t("Send email"),
  target: t("Email"),
};

interface EmailSuccessCardProps {
  subject?: string;
  to?: string[];
}

export function EmailSuccessCard({ subject, to = [] }: EmailSuccessCardProps) {
  const recipients = to.length > 0 ? to.join(", ") : t("recipients");

  return (
    <ActionStateCard
      header={EMAIL_HEADER}
      state="succeeded"
      title={subject ?? t("Email")}
      message={t("Email sent")}
    >
      <ChatCardMeta className="mt-0.5">
        {t("To: {recipients}", { recipients })}
      </ChatCardMeta>
    </ActionStateCard>
  );
}
