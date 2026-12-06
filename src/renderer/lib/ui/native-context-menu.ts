import { useCallback, useState } from "react";
import type { MouseEvent } from "react";

/** One row action for a native right-click menu. */
export type ContextMenuAction = {
  id: string;
  label: string;
  enabled?: boolean;
  run: () => void;
};

export type ContextMenuEntry =
  | ContextMenuAction
  | "separator"
  | false
  | null
  | undefined;

// On macOS a right-click selects the word under the cursor before the
// contextmenu event fires, so note whether text was selected at mousedown.
let selectedBeforeRightClick = false;
if (typeof document !== "undefined") {
  document.addEventListener(
    "mousedown",
    (event) => {
      if (event.button !== 2 && !(event.button === 0 && event.ctrlKey)) return;
      const selection = window.getSelection();
      selectedBeforeRightClick = Boolean(
        selection && !selection.isCollapsed && selection.toString().trim()
      );
    },
    true
  );
}

/** True when the user had selected text inside `element` before the click. */
function hasTextSelectionIn(element: Element): boolean {
  if (!selectedBeforeRightClick) return false;
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !selection.toString().trim()) {
    return false;
  }
  return element.contains(selection.anchorNode);
}

/**
 * Shows a native menu at the cursor and runs the picked action once the menu
 * has closed and focus is back.
 */
export async function openNativeContextMenu(
  entries: ContextMenuEntry[]
): Promise<void> {
  const list = entries.filter(
    (entry): entry is ContextMenuAction | "separator" => Boolean(entry)
  );
  const showContextMenu = window.collabute?.ui?.showContextMenu;
  if (!showContextMenu || list.length === 0) return;
  const picked = await showContextMenu(
    list.map((entry) =>
      entry === "separator"
        ? { type: "separator" as const }
        : { id: entry.id, label: entry.label, enabled: entry.enabled }
    )
  ).catch(() => null);
  const action = list.find(
    (entry): entry is ContextMenuAction =>
      entry !== "separator" && entry.id === picked
  );
  if (action) window.setTimeout(action.run, 0);
}

/**
 * Right-click for a row, like Finder: the row stays highlighted while its
 * menu is up. Selected text inside the row keeps the native Copy menu.
 */
export function useRowContextMenu() {
  const [menuOpen, setMenuOpen] = useState(false);
  const onContextMenu = useCallback(
    (event: MouseEvent<HTMLElement>, entries: ContextMenuEntry[]) => {
      if (hasTextSelectionIn(event.currentTarget)) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) return;
      event.preventDefault();
      event.stopPropagation();
      // Drop the word macOS just selected under the cursor.
      window.getSelection()?.removeAllRanges();
      setMenuOpen(true);
      void openNativeContextMenu(entries).finally(() => setMenuOpen(false));
    },
    []
  );
  return { menuOpen, onContextMenu };
}
