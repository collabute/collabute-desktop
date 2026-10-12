import { t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Add01Icon,
  CheckmarkCircle01Icon,
  Logout03Icon,
  Setting07Icon,
} from "@hugeicons/core-free-icons";
import { useEffect, useRef, type RefObject } from "react";
import type { AuthUser, StoredAccountSnapshot } from "@shared/types";
import { UserAvatar } from "@renderer/components/user-avatar";
import { MAX_STORED_ACCOUNTS } from "@shared/lib/account-vault";
import { cn } from "@renderer/lib/utils";

interface AccountSwitcherProps {
  user: AuthUser | null;
  accounts: StoredAccountSnapshot[];
  isOpen: boolean;
  onClose: () => void;
  onSwitchAccount: (userId: string) => void;
  onAddAccount: () => void;
  onSettingsClick: () => void;
  onLogout: () => void;
  switchDisabled?: boolean;
  switchDisabledReason?: string;
  closeRootRef?: RefObject<HTMLElement | null>;
}

export function AccountSwitcher({
  user,
  accounts,
  isOpen,
  onClose,
  onSwitchAccount,
  onAddAccount,
  onSettingsClick,
  onLogout,
  switchDisabled = false,
  switchDisabledReason,
  closeRootRef,
}: AccountSwitcherProps) {
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const root = closeRootRef?.current ?? dropdownRef.current;
      if (root && !root.contains(e.target as Node)) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, onClose, closeRootRef]);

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

  const canAddAccount = accounts.length < MAX_STORED_ACCOUNTS;
  const visibleAccounts =
    accounts.length > 0
      ? accounts
      : user
        ? [
            {
              id: user.id,
              email: user.email,
              name: user.name,
              image: user.image,
              organizationId: user.organizationId,
              organizationName: user.organizationName,
            } satisfies StoredAccountSnapshot,
          ]
        : [];

  return (
    <div
      ref={dropdownRef}
      className="absolute bottom-full start-0 end-0 z-50 mb-2 overflow-hidden rounded-lg border border-border bg-popover shadow-xl text-small"
      role="menu"
      aria-label={t("Accounts")}
    >
      <div className="max-h-72 overflow-y-auto p-1.5">
        {visibleAccounts.map((account) => {
          const isActive = account.id === user?.id;
          return (
            <button
              key={account.id}
              type="button"
              role="menuitemradio"
              aria-checked={isActive}
              // Identity rows (avatar, name, email) keep left-to-right order,
              // matching how names and addresses are written.
              dir="ltr"
              disabled={!isActive && switchDisabled}
              onClick={() => {
                if (isActive) {
                  onClose();
                  return;
                }
                onSwitchAccount(account.id);
                onClose();
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start sidebar-row-hover",
                isActive && "sidebar-glass-active",
                !isActive && switchDisabled && "cursor-not-allowed opacity-50"
              )}
            >
              <UserAvatar
                name={account.name}
                email={account.email}
                image={account.image}
                className="h-7 w-7 shrink-0"
                fallbackClassName="bg-gradient-to-br from-primary to-accent text-primary-foreground text-micro"
              />
              <span className="min-w-0 flex-1">
                <span
                  dir="auto"
                  className="block truncate font-medium text-foreground"
                >
                  {account.name || account.email}
                </span>
                <span
                  dir="auto"
                  className="block truncate text-caption text-muted-foreground"
                >
                  {account.organizationName || account.email}
                </span>
              </span>
              {isActive ? (
                <HugeiconsIcon
                  icon={CheckmarkCircle01Icon}
                  className="h-3.5 w-3.5 shrink-0 text-[var(--tone-mint)]"
                />
              ) : null}
            </button>
          );
        })}
      </div>

      {switchDisabled && switchDisabledReason ? (
        <p className="px-3 pb-2 text-caption text-muted-foreground">
          {switchDisabledReason}
        </p>
      ) : null}

      <div className="h-px bg-border" />

      <div className="p-1.5">
        <MenuItem
          icon={Add01Icon}
          label={t("Add account")}
          disabled={!canAddAccount || switchDisabled}
          onClick={() => {
            if (!canAddAccount || switchDisabled) return;
            onAddAccount();
            onClose();
          }}
        />
        <MenuItem
          icon={Setting07Icon}
          label={t("Settings")}
          onClick={() => {
            onSettingsClick();
            onClose();
          }}
        />
      </div>

      <div className="h-px bg-border" />

      <div className="p-1.5">
        <MenuItem
          icon={Logout03Icon}
          label={t("Sign out this account")}
          variant="danger"
          onClick={() => {
            onLogout();
            onClose();
          }}
        />
      </div>
    </div>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
  disabled = false,
  variant = "default",
}: {
  icon: typeof Add01Icon;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  variant?: "default" | "danger";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-small sidebar-row-hover",
        variant === "danger"
          ? "text-destructive hover:bg-destructive/10"
          : "text-muted-foreground hover:text-foreground",
        disabled && "cursor-not-allowed opacity-50"
      )}
    >
      <HugeiconsIcon icon={icon} className="h-3.5 w-3.5" />
      <span className="flex-1 text-start">{label}</span>
    </button>
  );
}
