import { t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Compass01Icon,
  Logout03Icon,
  Setting07Icon,
} from "@hugeicons/core-free-icons";
import { useEffect, useRef, type RefObject } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@renderer/lib/utils";

interface AccountMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onSettingsClick: () => void;
  onLogout: () => void;
  /** Replays the app tour on Home. */
  onTakeTour?: () => void;
  closeRootRef?: RefObject<HTMLElement | null>;
}

/** The profile row's menu: one person, one account. */
export function AccountMenu({
  isOpen,
  onClose,
  onSettingsClick,
  onLogout,
  onTakeTour,
  closeRootRef,
}: AccountMenuProps) {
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

  // Emil's popover recipe: grows out of the account button below it
  // (origin bottom), 200ms in, faster 150ms out, from scale 0.95, never 0.
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={dropdownRef}
          className="absolute bottom-full start-0 end-0 z-50 mb-2 origin-bottom overflow-hidden rounded-lg border border-border bg-popover shadow-xl text-small select-none"
          role="menu"
          aria-label={t("Account")}
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{
            opacity: 1,
            scale: 1,
            transition: { duration: 0.2, ease: [0.23, 1, 0.32, 1] },
          }}
          exit={{
            opacity: 0,
            scale: 0.95,
            // No second click on an item (e.g. Sign out) while it fades out.
            pointerEvents: "none",
            transition: { duration: 0.15, ease: [0.23, 1, 0.32, 1] },
          }}
        >
          <div className="p-1.5">
            <MenuItem
              icon={Setting07Icon}
              label={t("Settings")}
              onClick={() => {
                onSettingsClick();
                onClose();
              }}
            />
            {onTakeTour ? (
              <MenuItem
                icon={Compass01Icon}
                label={t("Take the tour")}
                onClick={() => {
                  onTakeTour();
                  onClose();
                }}
              />
            ) : null}
          </div>

          <div className="h-px bg-border" />

          <div className="p-1.5">
            <MenuItem
              icon={Logout03Icon}
              label={t("Sign out")}
              variant="danger"
              onClick={() => {
                onLogout();
                onClose();
              }}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
  variant = "default",
}: {
  icon: typeof Setting07Icon;
  label: string;
  onClick?: () => void;
  variant?: "default" | "danger";
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-small sidebar-row-hover",
        variant === "danger"
          ? "text-destructive hover:bg-destructive/10"
          : "text-muted-foreground hover:text-foreground"
      )}
    >
      <HugeiconsIcon icon={icon} className="h-3.5 w-3.5" />
      <span className="flex-1 text-start">{label}</span>
    </button>
  );
}
