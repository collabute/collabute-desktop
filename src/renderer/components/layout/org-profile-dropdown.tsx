import { useRef, useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { AuthUser } from "../../../shared/types";
import type { RefObject } from "react";

interface OrgProfileDropdownProps {
  user: AuthUser | null;
  isOpen: boolean;
  onClose: () => void;
  onSettingsClick: (
    tab?: "profile" | "integrations" | "mcp" | "team" | "refer" | "billing" | "organization" | "about"
  ) => void;
  onInviteClick?: () => void;
  onLogout: () => void;
  anchorRef: RefObject<HTMLButtonElement>;
}

function MenuItem({
  label,
  shortcut,
  onClick,
  variant = "default",
}: {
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
      <span className="text-left">{label}</span>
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
          label="Settings"
          shortcut="⌘ ,"
          onClick={() => {
            onSettingsClick();
            onClose();
          }}
        />
        {onInviteClick && (
          <MenuItem
            label="Invite and manage members"
            onClick={() => {
              onInviteClick();
              onClose();
            }}
          />
        )}
      </div>

      <div className="h-px bg-border my-1" />

      <div className="px-1">
        <MenuItem label="Log out" onClick={onLogout} variant="danger" />
      </div>
    </div>
  );

  return createPortal(dropdown, document.body);
}
