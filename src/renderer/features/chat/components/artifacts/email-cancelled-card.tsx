import { ActionStateCard } from "./action-card-states";
import { EMAIL_HEADER } from "./email-success-card";

export function EmailCancelledCard({ title }: { title?: string } = {}) {
  return (
    <ActionStateCard
      header={EMAIL_HEADER}
      state="cancelled"
      title={title}
      message="Email cancelled"
      detail="No email was sent."
    />
  );
}
