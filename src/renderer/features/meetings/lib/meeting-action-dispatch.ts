import { toast } from "sonner";
import type {
  DetectedAction,
  DetectedActionDispatchResponse,
} from "@shared/types";

const SUCCESS_LABEL: Partial<Record<DetectedAction["proposal"]["kind"], string>> = {
  CREATE_TASK: "Task created",
  SEND_MESSAGE: "Message sent",
  LOG_DECISION: "Decision logged",
  SAVE_NOTE: "Note saved",
};

/**
 * Surface the outcome of a smart-action dispatch: error toast on failure,
 * kind-appropriate success toast otherwise. ASK_AI results carry a pre-seeded
 * `chatPrompt` — those open the meeting AI chat via `onAskAI` instead of
 * toasting.
 */
export function notifyDispatchResult(
  action: DetectedAction,
  result: DetectedActionDispatchResponse,
  onAskAI?: (prompt: string) => void
): void {
  if (!result.success) {
    toast.error(result.error?.trim() || "Couldn't complete the action");
    return;
  }
  if (result.chatPrompt) {
    if (onAskAI) {
      onAskAI(result.chatPrompt);
    }
    return;
  }
  const label = SUCCESS_LABEL[action.proposal.kind];
  if (label) {
    toast.success(label);
  }
}
