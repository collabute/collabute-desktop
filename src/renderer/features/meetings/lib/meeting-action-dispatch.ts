import type {
  DetectedAction,
  DetectedActionDispatchResponse,
} from "@shared/types";

const SUCCESS_LABEL: Partial<
  Record<DetectedAction["proposal"]["kind"], string>
> = {
  CREATE_TASK: "Task created",
  SEND_MESSAGE: "Message sent",
  LOG_DECISION: "Decision logged",
  SAVE_NOTE: "Note saved",
  CREATE_SCHEDULE: "Routine started",
  CREATE_CALENDAR_EVENT: "Event scheduled",
};

export function meetingActionSuccessLabel(
  kind: DetectedAction["proposal"]["kind"]
): string | undefined {
  return SUCCESS_LABEL[kind];
}

export type MeetingActionFeedback = {
  tone: "success" | "error";
  message: string;
} | null;

/**
 * Translate a smart-action dispatch into contextual feedback for the owning
 * surface. ASK_AI results carry a pre-seeded `chatPrompt` and open the meeting
 * AI chat instead of returning a redundant success message.
 */
export function notifyDispatchResult(
  action: DetectedAction,
  result: DetectedActionDispatchResponse,
  onAskAI?: (prompt: string) => void
): MeetingActionFeedback {
  if (!result.success) {
    return {
      tone: "error",
      message: result.error?.trim() || "Couldn't complete the action",
    };
  }
  if (result.chatPrompt) {
    if (onAskAI) {
      onAskAI(result.chatPrompt);
    }
    return null;
  }
  const label = meetingActionSuccessLabel(action.proposal.kind);
  return label ? { tone: "success", message: label } : null;
}
