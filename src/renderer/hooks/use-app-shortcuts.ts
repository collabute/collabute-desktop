import { useEffect, useRef } from "react";
import {
  hasOpenShortcutOverlay,
  isEditableTarget,
  resolveAppShortcut,
  usesMacShortcuts,
  type AppShortcut,
} from "@renderer/lib/ui/shortcuts";

interface AppShortcutActions {
  enabled: boolean;
  canGoBack: boolean;
  onBack: () => void;
  onNewChat: () => void | Promise<void>;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onUsed?: (command: AppShortcut, key: string) => void;
}

/** Keep native listeners stable while the chat streams and action callbacks change. */
export function useAppShortcuts(actions: AppShortcutActions) {
  const current = useRef(actions);
  useEffect(() => {
    current.current = actions;
  }, [actions]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const actions = current.current;
      if (!actions.enabled || hasOpenShortcutOverlay()) return;
      const command = resolveAppShortcut(event, usesMacShortcuts());
      if (!command || command === "search") return; // Search belongs to the sidebar's dialog.
      if (command === "back") {
        if (!actions.canGoBack || isEditableTarget(event.target)) return;
        actions.onBack();
      } else if (command === "settings") actions.onOpenSettings();
      else if (command === "new-chat") void actions.onNewChat();
      else if (command === "help") actions.onOpenHelp();
      else if (command === "focus-composer") {
        const composer = Array.from(
          document.querySelectorAll<HTMLTextAreaElement>("[data-chat-composer]")
        ).find(
          (element) => element.getClientRects().length && !element.disabled
        );
        if (!composer) return;
        composer.focus();
      }
      event.preventDefault();
      actions.onUsed?.(command, event.key);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
