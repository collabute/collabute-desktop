import { t } from "@renderer/lib/i18n";
import { ActionStateCard } from "./action-card-states";
import { EMAIL_HEADER } from "./email-success-card";

export function EmailCancelledCard({ title }: { title?: string } = {}) {
  return (
    <ActionStateCard
      header={EMAIL_HEADER}
      state="cancelled"
      title={title}
      message={t("Email cancelled")}
      detail={t("No email was sent.")}
    />
  );
}
