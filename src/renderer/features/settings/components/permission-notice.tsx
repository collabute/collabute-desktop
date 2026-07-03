import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Shield01Icon } from "@hugeicons/core-free-icons";

interface PermissionNoticeProps {
  message?: string;
}

export function PermissionNotice({
  message = "Contact an organization admin to make changes.",
}: PermissionNoticeProps) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
      <HugeiconsIcon icon={Shield01Icon} weight="regular" className="h-3.5 w-3.5 text-muted-foreground" />
      <span>{message}</span>
    </div>
  );
}
