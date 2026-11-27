import type { MeetingDetectedPromptPayload } from "@shared/types";

export interface MeetingPromptOverlayState {
  prompt: MeetingDetectedPromptPayload | null;
  isSubmitting: boolean;
  feedback: string | null;
}

/**
 * State after main sends a prompt. A fresh prompt starts clean; an in-place
 * refresh of the same meeting keeps a "Take notes" that's in progress and
 * its feedback.
 */
export function applyMeetingPromptShow(
  state: MeetingPromptOverlayState,
  payload: MeetingDetectedPromptPayload
): MeetingPromptOverlayState {
  if (payload.updatedInPlace && state.prompt) {
    return { ...state, prompt: payload };
  }
  return { prompt: payload, isSubmitting: false, feedback: null };
}
