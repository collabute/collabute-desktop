import {
  nextMilestone,
  parseShownMilestones,
  type FlowMilestone,
  type FlowMilestoneProgress,
} from "@shared/flow-milestones";

type KeyValueStorage = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

const PREFIX = "flow-milestones:shown:";
const shownKey = (userId: string) => `${PREFIX}${userId}`;

export interface PickedMilestone {
  milestone: FlowMilestone;
  /** The stored list once this one has been seen; save it with `markMilestonesShown`. */
  shown: string[];
}

/**
 * The milestone to show now, without recording it: it's recorded once the card
 * is actually on screen. The first time (nothing stored), everything reached is
 * recorded silently and nothing is shown.
 */
export function pickMilestone(
  storage: KeyValueStorage,
  userId: string,
  progress: Pick<FlowMilestoneProgress, "totalWords" | "streak">
): PickedMilestone | null {
  const stored = parseShownMilestones(storage.getItem(shownKey(userId)));
  const decision = nextMilestone(progress, stored);
  if (stored === null) storage.setItem(shownKey(userId), JSON.stringify(decision.shown));
  return decision.milestone ? { milestone: decision.milestone, shown: decision.shown } : null;
}

/** Records milestones as shown, keeping whatever is already stored. */
export function markMilestonesShown(storage: KeyValueStorage, userId: string, shown: readonly string[]): void {
  const stored = parseShownMilestones(storage.getItem(shownKey(userId))) ?? [];
  storage.setItem(shownKey(userId), JSON.stringify([...new Set([...stored, ...shown])]));
}

/**
 * Forgets every account's shown milestones, so the next check records what's
 * reached silently. Used when milestone notes are turned back on, so old
 * progress made while they were off isn't celebrated.
 */
export function forgetShownMilestones(storage: KeyValueStorage): void {
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key?.startsWith(PREFIX)) keys.push(key);
  }
  for (const key of keys) storage.removeItem(key);
}
