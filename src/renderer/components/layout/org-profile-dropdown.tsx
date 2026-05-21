import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Logout03Icon, Setting07Icon, User02Icon } from "@hugeicons/core-free-icons";
import { useRef, useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { AuthUser } from "../../../shared/types";
import type { RefObject, ReactNode } from "react";

interface OrgProfileDropdownProps {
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
  anchorRef: RefObject<HTMLButtonElement>;
}

function MenuItem({
  icon,
  label,
  shortcut,
  onClick,
  variant = "default",
}: {
  icon?: ReactNode;
  label: string;
  shortcut?: string;
  onClick?: () => void;
  variant?: "default" | "danger";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center justify-between gap-4 px-2.5 py-1.5 rounded-md transition-colors text-[13px] ${
        variant === "danger"
          ? "text-red-400 hover:bg-red-500/10"
          : "text-foreground hover:bg-muted"
      }`}
    >
      <span className="flex items-center gap-2.5 text-left">
        {icon && <span className="shrink-0">{icon}</span>}
        <span>{label}</span>
      </span>
      {shortcut && (
        <span className="text-[11px] text-muted-foreground shrink-0">
          {shortcut}
        </span>
      )}
    </button>
  );
}

export function OrgProfileDropdown({
  user: _user,
  isOpen,
  onClose,
  onSettingsClick,
  onInviteClick,
  onLogout,
  anchorRef,
}: OrgProfileDropdownProps) {
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: 0, left: 0 });

  useLayoutEffect(() => {
    if (isOpen && anchorRef.current) {
      const rect = anchorRef.current.getBoundingClientRect();
      setPosition({
        top: rect.bottom + 4,
        left: rect.left,
      });
    }
  }, [isOpen, anchorRef]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        anchorRef.current &&
        !anchorRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen, onClose, anchorRef]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (isOpen) document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const dropdown = (
    <div
      ref={dropdownRef}
      className="fixed w-[240px] bg-popover border border-border rounded-lg shadow-xl overflow-hidden text-[13px] z-[100] py-1"
      style={{ top: position.top, left: position.left }}
    >
      <div className="px-1">
        <MenuItem
          icon={<HugeiconsIcon icon={Setting07Icon} size={14} weight="regular" />}
          label="Settings"
          shortcut="⌘ ,"
          onClick={() => {
            onSettingsClick();
            onClose();
          }}
        />
        {onInviteClick && (
          <MenuItem
            icon={<HugeiconsIcon icon={User02Icon} size={14} weight="regular" />}
            label="Invite team members"
            onClick={() => {
              onInviteClick();
              onClose();
            }}
          />
        )}
      </div>

      <div className="h-px bg-border my-1" />

      <div className="px-1">
        <MenuItem
          icon={<HugeiconsIcon icon={Logout03Icon} size={14} weight="regular" />}
          label="Log out"
          onClick={onLogout}
          variant="danger"
        />
      </div>
    </div>
  );

  return createPortal(dropdown, document.body);
}
