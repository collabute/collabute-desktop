import { motion } from "framer-motion";
import {
  VideoIcon,
  ClockIcon,
  UsersIcon,
  ChatIcon,
  CaretRightIcon,
  XIcon,
  SpinnerIcon,
  CheckCircleIcon,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { DateBadge } from "../ui/date-badge";

export interface RecentMeetingData {
  id: string;
  title: string | null;
  status: "PROCESSING" | "COMPLETED" | "FAILED";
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
  const isProcessing = meeting.status === "PROCESSING";
  const isCompleted = meeting.status === "COMPLETED";
  const isFailed = meeting.status === "FAILED";

  const formatDuration = (): string | null => {
    if (!meeting.actualStart || !meeting.actualEnd) return null;
    const start = new Date(meeting.actualStart);
    const end = new Date(meeting.actualEnd);
    const diffMs = end.getTime() - start.getTime();
    const diffMins = Math.round(diffMs / 60000);

    if (diffMins < 60) return `${diffMins} min`;
    const hours = Math.floor(diffMins / 60);
    const mins = diffMins % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  };

  const formatTimeAgo = (): string => {
    const endTime = meeting.actualEnd
      ? new Date(meeting.actualEnd)
      : new Date();
    const now = new Date();
    const diffMs = now.getTime() - endTime.getTime();
    const diffMins = Math.round(diffMs / 60000);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins} min ago`;
    const hours = Math.floor(diffMins / 60);
    if (hours < 24) return `${hours}h ago`;
    return "Earlier";
  };

  const meetingDate =
    meeting.actualStart || meeting.actualEnd || new Date().toISOString();
  const duration = formatDuration();

  return (
    <motion.div
      initial={{ opacity: 0, y: -20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -20, scale: 0.95 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="bg-card rounded-xl border border-border overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-start justify-between p-4 pb-3">
        <div className="flex items-start gap-3">
          {/* Date Badge */}
          <DateBadge date={meetingDate} />
          <div>
            <p className="text-sm font-medium text-foreground">
              {meeting.title || "Untitled Meeting"}
            </p>
            <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
              <span
                className={cn(
                  "flex items-center gap-1",
                  isProcessing && "text-accent",
                  isCompleted && "text-emerald-400",
                  isFailed && "text-red-400"
                )}
              >
                {isProcessing && (
                  <SpinnerIcon className="w-3 h-3 animate-spin" />
                )}
                {isCompleted && (
                  <CheckCircleIcon weight="fill" className="w-3 h-3" />
                )}
                {isFailed && <VideoIcon weight="fill" className="w-3 h-3" />}
                {isProcessing && "Processing..."}
                {isCompleted && "Completed"}
                {isFailed && "Failed"}
              </span>
              <span>·</span>
              <span>{formatTimeAgo()}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
        >
          <XIcon weight="fill" className="w-4 h-4" />
        </button>
      </div>

      {/* Stats */}
      <div className="flex items-center gap-4 px-4 pb-3 text-xs text-muted-foreground">
        {duration && (
          <span className="flex items-center gap-1">
            <ClockIcon weight="fill" className="w-3.5 h-3.5" />
            {duration}
          </span>
        )}
        {meeting.participantCount > 0 && (
          <span className="flex items-center gap-1">
            <UsersIcon weight="fill" className="w-3.5 h-3.5" />
            {meeting.participantCount} participant
            {meeting.participantCount !== 1 ? "s" : ""}
          </span>
        )}
      </div>

      {/* Actions */}
      <div className="flex border-t border-border">
        <button
          type="button"
          onClick={() => onViewDetails(meeting.id)}
          className="flex-1 flex items-center justify-center gap-2 px-4 py-3 text-sm text-muted-foreground hover:bg-muted/60 transition-colors"
        >
          <span>View Details</span>
          <CaretRightIcon weight="fill" className="w-4 h-4" />
        </button>

        <div className="w-px bg-border" />

        <button
          type="button"
          onClick={() => onAskAI(meeting.id)}
          disabled={isProcessing}
          className={cn(
            "flex-1 flex items-center justify-center gap-2 px-4 py-3 text-sm transition-colors",
            isProcessing
              ? "text-muted-foreground/60 cursor-not-allowed"
              : "text-accent hover:bg-accent/10"
          )}
        >
          <ChatIcon weight="fill" className="w-4 h-4" />
          <span>Ask AI</span>
        </button>
      </div>
    </motion.div>
  );
}
