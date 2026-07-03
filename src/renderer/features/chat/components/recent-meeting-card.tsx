import { motion } from "framer-motion";
import { MeetingCardMinimal } from "@renderer/features/meetings/components/meeting-card-minimal";
import {
  createDefaultMeetingViewerAccess,
  type MeetingListItem,
} from "@shared/types";

export interface RecentMeetingData {
  id: string;
  title: string | null;
  status: "PROCESSING" | "TRANSCRIPT_READY" | "COMPLETED" | "FAILED";
  actualStart: string | null;
  actualEnd: string | null;
  participantCount: number;
  hasTranscription: boolean;
}

interface RecentMeetingCardProps {
  meeting: RecentMeetingData;
  onViewDetails: (meetingId: string) => void;
  onAskAI: (meetingId: string) => void;
  onDismiss: () => void;
}

export function RecentMeetingCard({
  meeting,
  onViewDetails,
  onAskAI,
  onDismiss,
}: RecentMeetingCardProps) {
  const mappedMeeting: MeetingListItem = {
    id: meeting.id,
    title: meeting.title,
    source: "MANUAL",
    status: meeting.status,
    scheduledStart: null,
    actualStart: meeting.actualStart,
    actualEnd: meeting.actualEnd,
    createdAt:
      meeting.actualEnd || meeting.actualStart || new Date().toISOString(),
    participantCount: meeting.participantCount,
    taskCount: 0,
    hasTranscription: meeting.hasTranscription,
    mode: "STANDARD",
    viewerAccess: createDefaultMeetingViewerAccess(),
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -20, scale: 0.95 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="overflow-hidden"
    >
      <MeetingCardMinimal
        meeting={mappedMeeting}
        className="border-none"
        onClick={() => onViewDetails(meeting.id)}
        showActions
        showStatus
        onViewDetails={() => onViewDetails(meeting.id)}
        onChatWithAI={() => onAskAI(meeting.id)}
        isChatWithAIDisabled={meeting.status === "PROCESSING"}
        showFolderControl={false}
        onDismiss={onDismiss}
      />
    </motion.div>
  );
}
