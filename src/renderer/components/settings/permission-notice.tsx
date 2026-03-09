import { ShieldWarningIcon } from "@phosphor-icons/react";

interface PermissionNoticeProps {
  message?: string;
}

export function PermissionNotice({
  message = "Contact an organization admin to make changes.",
}: PermissionNoticeProps) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
      <ShieldWarningIcon
        weight="regular"
        className="h-3.5 w-3.5 text-muted-foreground"
      />
      <span>{message}</span>
    </div>
  );
}
