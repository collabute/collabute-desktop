import { Video01Icon } from "@hugeicons/core-free-icons";
import { Streamdown } from "streamdown";
import { code } from "@streamdown/code";
import { STREAMDOWN_LINK_SAFETY } from "@renderer/lib/streamdown-link-safety";
import type { MeetingSummaryArtifactData } from "@renderer/features/chat/components/types";
import {
  ChatCard,
  ChatCardBody,
  ChatCardDescription,
  ChatCardFooter,
  ChatCardMeta,
  ChatCardNotice,
  ChatCardTitle,
  StatusPill,
  chatCardLinkClass,
  type ChatStatusTone,
} from "@renderer/features/chat/components/chat-card";
import { ActionCardHeader } from "./action-card-states";

interface MeetingSummaryCardProps {
  meeting: MeetingSummaryArtifactData;
  onViewMeeting?: (meetingId: string) => void;
}

const STATUS: Record<string, { tone: ChatStatusTone; label: string }> = {
  COMPLETED: { tone: "success", label: "Completed" },
  PROCESSING: { tone: "running", label: "Processing" },
  IN_PROGRESS: { tone: "running", label: "In progress" },
  SCHEDULED: { tone: "neutral", label: "Scheduled" },
  FAILED: { tone: "danger", label: "Failed" },
};

function formatWhen(meeting: MeetingSummaryArtifactData): string {
  const date = meeting.actualStart || meeting.scheduledStart || meeting.createdAt;
  if (!date) return "Unknown date";
  const d = new Date(date);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  if (d.toDateString() === now.toDateString()) return `Today at ${time}`;
  if (d.toDateString() === yesterday.toDateString()) return `Yesterday at ${time}`;
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function MeetingSummaryCard({
  meeting,
  onViewMeeting,
}: MeetingSummaryCardProps) {
  const status = STATUS[meeting.status] ?? STATUS.SCHEDULED;
  const isProcessing = meeting.status === "PROCESSING";

  return (
    <ChatCard>
      <ActionCardHeader
        header={{ icon: Video01Icon, verb: "Meeting summary", target: formatWhen(meeting) }}
        status={<StatusPill tone={status.tone}>{status.label}</StatusPill>}
      />
      <ChatCardBody>
        <ChatCardTitle>{meeting.title || "Untitled meeting"}</ChatCardTitle>
        {meeting.participantCount > 0 ? (
          <ChatCardMeta className="mt-0.5">
            {meeting.participantCount} participant{meeting.participantCount === 1 ? "" : "s"}
          </ChatCardMeta>
        ) : null}
        {isProcessing ? (
          <ChatCardNotice tone="info">
            This meeting is still being processed. The summary will be available soon.
          </ChatCardNotice>
        ) : meeting.brief ? (
          <div className="chat-card-markdown mt-2.5">
            <Streamdown mode="static" plugins={{ code }} linkSafety={STREAMDOWN_LINK_SAFETY}>
              {meeting.brief}
            </Streamdown>
          </div>
        ) : (
          <ChatCardDescription>No summary available for this meeting.</ChatCardDescription>
        )}
      </ChatCardBody>
      {onViewMeeting ? (
        <ChatCardFooter>
          <button
            type="button"
            onClick={() => onViewMeeting(meeting.id)}
            className={chatCardLinkClass}
          >
            View full meeting
          </button>
        </ChatCardFooter>
      ) : null}
    </ChatCard>
  );
}
