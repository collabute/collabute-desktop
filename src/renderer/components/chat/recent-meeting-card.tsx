import { motion } from 'framer-motion';
import { Video, Clock, Users, MessageSquare, ChevronRight, X, Loader2, CheckCircle } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface RecentMeetingData {
  id: string;
  title: string | null;
  status: 'PROCESSING' | 'COMPLETED' | 'FAILED';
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
  const isProcessing = meeting.status === 'PROCESSING';
  const isCompleted = meeting.status === 'COMPLETED';
  const isFailed = meeting.status === 'FAILED';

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
    const endTime = meeting.actualEnd ? new Date(meeting.actualEnd) : new Date();
    const now = new Date();
    const diffMs = now.getTime() - endTime.getTime();
    const diffMins = Math.round(diffMs / 60000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} min ago`;
    const hours = Math.floor(diffMins / 60);
    if (hours < 24) return `${hours}h ago`;
    return 'Earlier';
  };

  const duration = formatDuration();

  return (
    <motion.div
      initial={{ opacity: 0, y: -20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -20, scale: 0.95 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="bg-gradient-to-br from-neutral-900 to-neutral-900/80 rounded-xl border border-neutral-800 overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-start justify-between p-4 pb-3">
        <div className="flex items-start gap-3">
          <div className={cn(
            "w-10 h-10 rounded-lg flex items-center justify-center shrink-0",
            isProcessing && "bg-amber-600/20",
            isCompleted && "bg-emerald-600/20",
            isFailed && "bg-red-600/20"
          )}>
            {isProcessing ? (
              <Loader2 className="w-5 h-5 text-amber-400 animate-spin" />
            ) : isCompleted ? (
              <CheckCircle className="w-5 h-5 text-emerald-400" />
            ) : (
              <Video className="w-5 h-5 text-red-400" />
            )}
          </div>
          <div>
            <p className="text-sm font-medium text-white">
              {meeting.title || 'Untitled Meeting'}
            </p>
            <div className="flex items-center gap-2 mt-1 text-xs text-neutral-500">
              <span className={cn(
                isProcessing && "text-amber-400",
                isCompleted && "text-emerald-400",
                isFailed && "text-red-400"
              )}>
                {isProcessing && 'Processing...'}
                {isCompleted && 'Completed'}
                {isFailed && 'Failed'}
              </span>
              <span>·</span>
              <span>{formatTimeAgo()}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="p-1.5 text-neutral-500 hover:text-neutral-300 hover:bg-neutral-800 rounded-lg transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Stats */}
      <div className="flex items-center gap-4 px-4 pb-3 text-xs text-neutral-400">
        {duration && (
          <span className="flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            {duration}
          </span>
        )}
        {meeting.participantCount > 0 && (
          <span className="flex items-center gap-1">
            <Users className="w-3.5 h-3.5" />
            {meeting.participantCount} participant{meeting.participantCount !== 1 ? 's' : ''}
          </span>
        )}
      </div>

      {/* Actions */}
      <div className="flex border-t border-neutral-800">
        <button
          type="button"
          onClick={() => onViewDetails(meeting.id)}
          className="flex-1 flex items-center justify-center gap-2 px-4 py-3 text-sm text-neutral-300 hover:bg-neutral-800/50 transition-colors"
        >
          <span>View Details</span>
          <ChevronRight className="w-4 h-4" />
        </button>

        <div className="w-px bg-neutral-800" />

        <button
          type="button"
          onClick={() => onAskAI(meeting.id)}
          disabled={isProcessing}
          className={cn(
            "flex-1 flex items-center justify-center gap-2 px-4 py-3 text-sm transition-colors",
            isProcessing
              ? "text-neutral-600 cursor-not-allowed"
              : "text-blue-400 hover:bg-blue-600/10"
          )}
        >
          <MessageSquare className="w-4 h-4" />
          <span>Ask AI</span>
        </button>
      </div>
    </motion.div>
  );
}
