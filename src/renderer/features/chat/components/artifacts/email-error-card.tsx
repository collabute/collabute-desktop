import { ActionStateCard } from "./action-card-states";
import { EMAIL_HEADER } from "./email-success-card";

interface EmailErrorCardProps {
  message?: string;
  title?: string;
}

export function EmailErrorCard({ message, title }: EmailErrorCardProps) {
  return (
    <ActionStateCard
      header={EMAIL_HEADER}
      state="failed"
      title={title ?? "Failed to send email"}
      message={message ?? "An error occurred. Please try again."}
    />
  );
}
