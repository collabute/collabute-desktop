/** The sidebar's Connect Chrome card comes back this long after Dismiss. */
export const FLOW_CHROME_PROMPT_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

export interface FlowChromePromptStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function getFlowChromePromptStorageKey(userId?: string | null): string {
  return `collabute:flow-chrome:sidebar-prompt-dismissed-at:${userId ?? "anonymous"}`;
}

/** When the card was last dismissed (ms since epoch), or null. */
export function readFlowChromePromptDismissedAt(
  storage: FlowChromePromptStorage,
  userId?: string | null
): number | null {
  try {
    const raw = storage.getItem(getFlowChromePromptStorageKey(userId));
    if (raw === null) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

export function dismissFlowChromePrompt(
  storage: FlowChromePromptStorage,
  userId: string | null | undefined,
  now: number = Date.now()
): void {
  try {
    storage.setItem(getFlowChromePromptStorageKey(userId), String(now));
  } catch {
    // Storage full or blocked: the card just comes back next launch.
  }
}

/**
 * True while a dismissal is less than seven days old. If the clock moved back
 * by more than that, the stored time is nonsense and the card shows again.
 */
export function isFlowChromePromptSnoozed(
  storage: FlowChromePromptStorage,
  userId: string | null | undefined,
  now: number = Date.now()
): boolean {
  const dismissedAt = readFlowChromePromptDismissedAt(storage, userId);
  if (dismissedAt === null) return false;
  const elapsed = now - dismissedAt;
  return (
    elapsed < FLOW_CHROME_PROMPT_SNOOZE_MS &&
    elapsed > -FLOW_CHROME_PROMPT_SNOOZE_MS
  );
}
