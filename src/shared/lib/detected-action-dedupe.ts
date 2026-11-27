import type { DetectedAction, DetectedActionStatus } from "../types";

/**
 * Detection can store the same smart action several times for one meeting
 * (rolling live pass + post pass, or repeated detections over overlapping
 * windows). These helpers collapse those duplicates on the client so older
 * meetings with duplicates already stored still show each action once.
 */

export interface DetectedActionGroup {
  /** The action to show and act on for this group. */
  primary: DetectedAction;
  /** Every action in the group, earliest first (includes `primary`). */
  members: DetectedAction[];
}

/** Statuses meaning someone already acted on the action. */
const ACTED_STATUSES: ReadonlySet<DetectedActionStatus> = new Set([
  "EXECUTED",
  "APPROVED",
  "DISPATCHING",
]);

/** Lowercase, strip punctuation, collapse whitespace. */
export function normalizeActionTitle(title: string | null | undefined): string {
  return (title ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function duplicateKey(action: DetectedAction): string {
  const title = normalizeActionTitle(action.proposal.title);
  // An untitled action has nothing to compare on; never collapse it.
  if (!title) return `id:${action.id}`;
  return `${action.intent}\u0000${title}`;
}

function createdAtMs(action: DetectedAction): number {
  const ms = Date.parse(action.createdAt);
  return Number.isNaN(ms) ? Number.POSITIVE_INFINITY : ms;
}

/**
 * Group actions that share an intent and a normalized title. Groups keep the
 * order in which they first appear in `actions`. Each group's primary is the
 * earliest member, unless a member was already acted on (executed, approved
 * or running): then the earliest of those, so a duplicate that was already
 * turned into a task never shows up as pending again.
 */
export function groupDuplicateActions(
  actions: readonly DetectedAction[]
): DetectedActionGroup[] {
  const byKey = new Map<string, { index: number; action: DetectedAction }[]>();
  actions.forEach((action, index) => {
    const key = duplicateKey(action);
    const bucket = byKey.get(key);
    if (bucket) bucket.push({ index, action });
    else byKey.set(key, [{ index, action }]);
  });

  return Array.from(byKey.values()).map((bucket) => {
    const members = [...bucket]
      .sort(
        (a, b) =>
          createdAtMs(a.action) - createdAtMs(b.action) || a.index - b.index
      )
      .map((entry) => entry.action);
    const primary =
      members.find((member) => ACTED_STATUSES.has(member.status)) ??
      members[0]!;
    return { primary, members };
  });
}

/** One action per duplicate group (see `groupDuplicateActions`). */
export function dedupeDetectedActions(
  actions: readonly DetectedAction[]
): DetectedAction[] {
  return groupDuplicateActions(actions).map((group) => group.primary);
}
