import type { NativeContextMenuItem } from "../../shared/types";

const MAX_ITEMS = 24;
const MAX_LABEL = 120;
const MAX_ID = 64;

/**
 * Keeps only well-formed menu entries from the renderer: bounded count and
 * lengths, no leading or doubled separators.
 */
export function sanitizeContextMenuItems(
  raw: unknown
): NativeContextMenuItem[] {
  if (!Array.isArray(raw)) return [];
  const items: NativeContextMenuItem[] = [];
  for (const entry of raw.slice(0, MAX_ITEMS)) {
    if (!entry || typeof entry !== "object") continue;
    const value = entry as Record<string, unknown>;
    if (value.type === "separator") {
      const last = items[items.length - 1];
      if (last && last.type !== "separator") items.push({ type: "separator" });
      continue;
    }
    const { id, label, enabled } = value;
    if (typeof id !== "string" || typeof label !== "string") continue;
    const cleanId = id.trim().slice(0, MAX_ID);
    const cleanLabel = label.trim().slice(0, MAX_LABEL);
    if (!cleanId || !cleanLabel) continue;
    items.push({ id: cleanId, label: cleanLabel, enabled: enabled !== false });
  }
  while (items.length > 0 && items[items.length - 1].type === "separator") {
    items.pop();
  }
  return items;
}
