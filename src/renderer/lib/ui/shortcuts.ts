import { t } from "@renderer/lib/i18n";

export type AppShortcut =
  | "search"
  | "settings"
  | "new-chat"
  | "focus-composer"
  | "back"
  | "help";

type ShortcutEvent = Pick<
  KeyboardEvent,
  | "key"
  | "metaKey"
  | "ctrlKey"
  | "shiftKey"
  | "altKey"
  | "repeat"
  | "isComposing"
  | "defaultPrevented"
>;

/** Resolve exact chords only: never consume IME input, key-repeat, or handled events. */
export function resolveAppShortcut(
  event: ShortcutEvent,
  isMac: boolean
): AppShortcut | null {
  if (
    event.defaultPrevented ||
    event.repeat ||
    event.isComposing ||
    event.altKey
  )
    return null;
  if (isMac ? !event.metaKey || event.ctrlKey : !event.ctrlKey || event.metaKey)
    return null;
  const key = event.key.toLowerCase();
  if (event.shiftKey) return key === "o" ? "new-chat" : null;
  const commands: Record<string, AppShortcut> = {
    k: "search",
    ",": "settings",
    l: "focus-composer",
    "[": "back",
    "/": "help",
  };
  return commands[key] ?? null;
}

export function usesMacShortcuts() {
  return (
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad/.test(navigator.platform)
  );
}

export function hasOpenShortcutOverlay() {
  return Boolean(
    document.querySelector(
      '[role="dialog"]:not([data-state="closed"]), [role="alertdialog"]:not([data-state="closed"]), [role="menu"]:not([data-state="closed"]), [data-radix-popper-content-wrapper]'
    )
  );
}

export function isEditableTarget(target: EventTarget | null) {
  return (
    target instanceof Element &&
    Boolean(
      target.closest(
        'input, textarea, select, [contenteditable="true"], [role="textbox"]'
      )
    )
  );
}

export const APP_SHORTCUTS = [
  { label: t("Search meetings"), key: "K" },
  { label: t("Start a new chat"), key: "O", shift: true },
  { label: t("Focus the message box"), key: "L" },
  { label: t("Open settings"), key: "," },
  { label: t("Go back"), key: "[" },
  { label: t("Keyboard shortcuts"), key: "/" },
] as const;
