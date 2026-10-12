import { RefreshIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { cn } from "@renderer/lib/utils";
import { useAppVersion } from "@renderer/features/settings/hooks/use-app-version";
import { useUpdateStatus } from "@renderer/features/settings/hooks/use-update-status";
import type { UpdateStatus } from "@shared/types";
import { t } from "@renderer/lib/i18n";

function getUpdateLabel(status: UpdateStatus): string {
  switch (status.status) {
    case "checking":
      return t("Checking…");
    case "available":
      return t("Update available");
    case "downloading":
      return t("Downloading update");
    case "downloaded":
      return t("Restart to update");
    case "not-available":
      return t("Up to date");
    default:
      return t("Check for updates");
  }
}

function hasPendingUpdate(status: UpdateStatus): boolean {
  return (
    status.status === "available" ||
    status.status === "downloading" ||
    status.status === "downloaded"
  );
}

interface SidebarVersionFooterProps {
  isCompact: boolean;
  isActive: boolean;
  onClick: () => void;
}

/** The settings sidebar's last line: app version, linking to the About page. */
export function SidebarVersionFooter({
  isCompact,
  isActive,
  onClick,
}: SidebarVersionFooterProps) {
  const version = useAppVersion();
  const { status } = useUpdateStatus();
  const updateLabel = getUpdateLabel(status);
  const label = version
    ? t("v{version} · {status}", { version, status: updateLabel })
    : updateLabel;
  const showDot = hasPendingUpdate(status);

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group relative flex items-center rounded-md text-meta sidebar-row-hover",
        isCompact ? "justify-center p-2" : "w-full gap-2 px-3 py-1.5",
        isActive && "sidebar-glass-active"
      )}
      title={isCompact ? label : undefined}
      aria-label={label}
    >
      {isCompact ? (
        <HugeiconsIcon
          icon={RefreshIcon}
          size={16}
          className="text-muted-foreground transition-colors group-hover:text-foreground"
        />
      ) : (
        <span
          className={cn(
            "truncate tabular-nums transition-colors group-hover:text-foreground",
            isActive ? "text-foreground" : "text-muted-foreground"
          )}
        >
          {label}
        </span>
      )}
      {showDot && (
        <span
          aria-hidden
          className={cn(
            "size-1.5 shrink-0 rounded-full bg-primary",
            isCompact && "absolute end-1.5 top-1.5"
          )}
        />
      )}
    </button>
  );
}
