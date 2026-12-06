/**
 * Tells open notes panels that the server copy of a meeting's notes changed,
 * so they re-sync instead of later saving over it. Fired when the chat
 * agent's addMeetingNote tool (which appends to the server note) completes.
 */

export const ADD_MEETING_NOTE_TOOL_NAME = "addMeetingNote";

export const MEETING_NOTES_REMOTE_CHANGED_EVENT =
  "collabute:meeting-notes-remote-changed";

export interface MeetingNotesRemoteChangedDetail {
  /** The meeting whose notes changed; null when the tool result lacks it. */
  meetingId: string | null;
}

/**
 * Returns the change to announce for a chat tool result, or null when the
 * result is not a successful addMeetingNote.
 */
export function meetingNotesChangeFromToolResult(toolResult: {
  name?: string;
  result?: unknown;
}): MeetingNotesRemoteChangedDetail | null {
  if (toolResult.name !== ADD_MEETING_NOTE_TOOL_NAME) return null;
  const result =
    toolResult.result && typeof toolResult.result === "object"
      ? (toolResult.result as Record<string, unknown>)
      : {};
  if (result.ok === false || typeof result.error === "string") return null;
  const meetingId =
    typeof result.meetingId === "string" && result.meetingId.trim()
      ? result.meetingId
      : null;
  return { meetingId };
}

export function notifyMeetingNotesToolResult(toolResult: {
  name?: string;
  result?: unknown;
}): void {
  const detail = meetingNotesChangeFromToolResult(toolResult);
  if (!detail || typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<MeetingNotesRemoteChangedDetail>(
      MEETING_NOTES_REMOTE_CHANGED_EVENT,
      { detail }
    )
  );
}
