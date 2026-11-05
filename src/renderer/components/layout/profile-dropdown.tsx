import { t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  CheckmarkCircle01Icon,
  GearsIcon,
  Logout03Icon,
  QuestionIcon,
  User02Icon,
} from "@hugeicons/core-free-icons";
import { useRef, useEffect } from "react";
import { usesMacShortcuts } from "@renderer/lib/ui/shortcuts";
import type { AuthUser } from "@shared/types";

interface ProfileDropdownProps {
  user: AuthUser | null;
  isOpen: boolean;
  onClose: () => void;
  onSettingsClick: (
    tab?:
      | "profile"
      | "ai-behavior"
      | "notifications"
      | "integrations"
      | "mcp"
      | "team"
      | "refer"
      | "billing"
      | "organization"
      | "about"
  ) => void;
  onInviteClick?: () => void;
  onLogout: () => void;
}

export function ProfileDropdown({
  user,
  isOpen,
  onClose,
  onSettingsClick,
  onInviteClick,
  onLogout,
}: ProfileDropdownProps) {
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener("keydown", handleEscape);
    }

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const userName = user?.name || t("User");
  const userInitial = userName[0]?.toUpperCase() || "U";

  // Organization info - if user has organizationId, they're in an org
  const hasOrganization = !!user?.organizationId;
  const orgName = user?.organizationName || t("Personal workspace");
  const orgInitial = orgName[0]?.toUpperCase() || "P";

  return (
    <div
      ref={dropdownRef}
      className="absolute bottom-full start-0 end-0 mb-2 bg-popover border border-border rounded-lg shadow-xl overflow-hidden text-small"
    >
      {/* User header */}
      <div className="p-3 flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center">
          <span className="text-foreground font-semibold text-sm">
            {userInitial}
          </span>
        </div>
        <div>
          <p className="font-medium text-foreground leading-tight">
            {userName}
          </p>
          <p className="text-caption text-muted-foreground">
            {hasOrganization ? orgName : t("Personal workspace")}
          </p>
        </div>
      </div>

      {/* Invite button */}
      <div className="px-2.5 pb-2.5">
        <button
          type="button"
          onClick={() => {
            onInviteClick?.();
            onClose();
          }}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 bg-muted hover:bg-muted/80 text-foreground text-meta font-medium rounded-md transition-colors"
        >
          <HugeiconsIcon
            icon={User02Icon}
            weight="fill"
            className="w-3.5 h-3.5"
          />
          {t("Invite teammates")}
        </button>
      </div>

      <div className="h-px bg-border" />

      {/* User email */}
      <div className="px-3 py-2">
        <p className="text-caption text-muted-foreground">{user?.email}</p>
      </div>

      {/* Organization/Workspace - shown below email */}
      <div className="px-1.5 pb-1.5">
        <button
          type="button"
          className="w-full flex items-center gap-2 px-2 py-1.5 hover:bg-muted rounded-md transition-colors"
        >
          <div className="w-5 h-5 rounded bg-muted flex items-center justify-center">
            <span className="text-foreground text-micro font-semibold">
              {orgInitial}
            </span>
          </div>
          <span className="flex-1 text-foreground text-start">{orgName}</span>
          <HugeiconsIcon
            icon={CheckmarkCircle01Icon}
            className="w-3.5 h-3.5 text-[var(--tone-mint)]"
          />
        </button>
      </div>

      <div className="h-px bg-border" />

      {/* Menu items */}
      <div className="p-1.5">
        <MenuItem
          icon={<HugeiconsIcon icon={QuestionIcon} weight="fill" />}
          label={t("Help Center")}
        />
        <MenuItem
          icon={<HugeiconsIcon icon={GearsIcon} weight="fill" />}
          label={t("Settings")}
          shortcut={usesMacShortcuts() ? "⌘ ," : "Ctrl+,"}
          onClick={() => {
            onSettingsClick();
            onClose();
          }}
        />
      </div>

      <div className="h-px bg-border" />

      {/* Logout */}
      <div className="p-1.5">
        <MenuItem
          icon={<HugeiconsIcon icon={Logout03Icon} weight="regular" />}
          label={t("Log out")}
          onClick={onLogout}
          variant="danger"
        />
      </div>
    </div>
  );
}

function MenuItem({
  icon,
  label,
  shortcut,
  onClick,
  variant = "default",
}: {
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
  onClick?: () => void;
  variant?: "default" | "danger";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md transition-colors text-small ${
        variant === "danger"
          ? "text-destructive hover:bg-destructive/10"
          : "text-muted-foreground hover:bg-muted"
      }`}
    >
      <span className="w-4 h-4 text-muted-foreground flex items-center justify-center [&>svg]:w-3.5 [&>svg]:h-3.5">
        {icon}
      </span>
      <span className="flex-1 text-start">{label}</span>
      {shortcut && (
        <span className="text-caption text-muted-foreground">{shortcut}</span>
      )}
    </button>
  );
}
