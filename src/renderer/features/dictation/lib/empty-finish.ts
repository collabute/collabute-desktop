/**
 * What the dictation overlay does when a turn finishes with no text.
 * Normally nothing was said, and it just closes ("discard"). When the
 * provider dropped the stream during the turn, the user may well have
 * spoken and lost it: then it says so ("dropped") instead of closing
 * silently.
 */
export type EmptyFinish = "discard" | "dropped";

export function emptyFinishAction(streamDropped: boolean): EmptyFinish {
  return streamDropped ? "dropped" : "discard";
}
