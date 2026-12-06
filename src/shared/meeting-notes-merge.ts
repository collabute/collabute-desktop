/**
 * Text rules for a user's private meeting notes, shared by the main process
 * (sync with the server) and the renderer (edits made while a save or sync was
 * in flight). The server is a second writer: the chat agent's addMeetingNote
 * tool appends to the note. These rules never drop either side's text.
 */

/** Server cap on one note (meeting-service MEETING_USER_NOTE_MAX_BYTES). */
export const MEETING_NOTES_MAX_BYTES = 90_000;

/** What GET returns as updatedAt for a note the server has never stored. */
export const MEETING_NOTES_NEVER_STORED_AT = "1970-01-01T00:00:00.001Z";

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function isMeetingNotesTooLarge(content: string): boolean {
  return utf8ByteLength(content) > MEETING_NOTES_MAX_BYTES;
}

/**
 * True when two server timestamps name the same instant (to the millisecond).
 * Only ever compares server timestamps with each other, never the local clock.
 */
export function sameServerTimestamp(
  a: string | null | undefined,
  b: string | null | undefined
): boolean {
  if (!a || !b) return false;
  const left = Date.parse(a);
  const right = Date.parse(b);
  if (Number.isNaN(left) || Number.isNaN(right)) return a === b;
  return left === right;
}

/** Joins two blocks of notes with one blank line between them. */
function joinBlocks(first: string, second: string): string {
  if (!first) return second;
  if (!second) return first;
  if (first.endsWith("\n\n")) return `${first}${second}`;
  if (first.endsWith("\n")) return `${first}\n${second}`;
  return `${first}\n\n${second}`;
}

/**
 * True when `text` already ends with `block` as its own block (the whole text,
 * or after a blank line), which is how joinBlocks appends. A match in the
 * middle of a line or of another block does not count: "- Follow up with Sam"
 * does not contain the agent's block "Follow up with Sam".
 */
function endsWithBlock(text: string, block: string): boolean {
  const end = text.trimEnd();
  const tail = block.trim();
  if (!tail) return true;
  return end === tail || end.endsWith(`\n\n${tail}`);
}

/**
 * Merges a local and a remote version of a note that both may have changed
 * since `base`, the last version both sides agreed on (null when unknown).
 * Never drops text from either side; when unsure it keeps both.
 *
 * - Remote unchanged since base, or empty: keep local.
 * - Local unchanged since base: take remote.
 * - Remote is base plus appended text (the agent's append; with an empty base
 *   all of remote counts as appended): add the new text after local, unless
 *   local already ends with exactly that block (merged before).
 * - Base unknown (null): local, a blank line, then remote.
 * - Otherwise: keep local if it already ends with remote as a block, else
 *   local, a blank line, then remote.
 */
export function mergeNoteText(input: {
  local: string;
  remote: string;
  base: string | null;
}): string {
  const { local, remote, base } = input;

  if (remote === local) return local;
  if (base !== null && remote === base) return local;
  if (base !== null && local === base) return remote;
  if (!remote.trim()) return local;

  if (base !== null && remote.startsWith(base)) {
    const added = remote.slice(base.length).replace(/^\s+/, "");
    if (!added.trim() || endsWithBlock(local, added)) return local;
    return joinBlocks(local, added);
  }

  if (base !== null && endsWithBlock(local, remote)) return local;
  return joinBlocks(local, remote);
}
