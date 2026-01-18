import { motion } from 'framer-motion';
import { FileText, Calendar, Users, ChevronRight, Loader2 } from 'lucide-react';
import { Streamdown } from 'streamdown';
import type { MeetingSummaryArtifactData } from '../types';
import { cn } from '../../../lib/utils';

interface MeetingSummaryCardProps {
  meeting: MeetingSummaryArtifactData;
  onViewMeeting?: (meetingId: string) => void;
}

const STATUS_STYLES: Record<string, { bg: string; text: string; label: string }> = {
  COMPLETED: { bg: 'bg-emerald-600/20', text: 'text-emerald-400', label: 'Completed' },
  PROCESSING: { bg: 'bg-amber-600/20', text: 'text-amber-400', label: 'Processing' },
  IN_PROGRESS: { bg: 'bg-amber-600/20', text: 'text-amber-400', label: 'In Progress' },
  SCHEDULED: { bg: 'bg-neutral-600/20', text: 'text-neutral-400', label: 'Scheduled' },
  FAILED: { bg: 'bg-red-600/20', text: 'text-red-400', label: 'Failed' },
};

export function MeetingSummaryCard({ meeting, onViewMeeting }: MeetingSummaryCardProps) {
  const formatDate = (): string => {
    const date = meeting.actualStart || meeting.scheduledStart || meeting.createdAt;
    if (!date) return 'Unknown date';
    
    const d = new Date(date);
    const now = new Date();

    const isToday = d.toDateString() === now.toDateString();
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const isYesterday = d.toDateString() === yesterday.toDateString();

    const timeStr = d.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });

    if (isToday) return `Today at ${timeStr}`;
    if (isYesterday) return `Yesterday at ${timeStr}`;

    return d.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  const statusStyle = STATUS_STYLES[meeting.status] || STATUS_STYLES.SCHEDULED;
  const isProcessing = meeting.status === 'PROCESSING';

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="bg-neutral-900/80 rounded-xl p-4 border border-neutral-800"
    >
      {/* Header */}
      <div className="flex items-center gap-2 text-xs text-neutral-500 mb-3">
        <FileText className="w-3.5 h-3.5" />
        <span>Meeting Summary</span>
      </div>

      {/* Meeting Info */}
      <div className="mb-4">
        <div className="flex items-center gap-2 mb-2">
          <h3 className="text-sm font-medium text-white">
            {meeting.title || 'Untitled Meeting'}
          </h3>
          <span
            className={cn(
              'px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0',
              statusStyle.bg,
              statusStyle.text
            )}
          >
            {statusStyle.label}
          </span>
        </div>

        <div className="flex items-center gap-4 text-xs text-neutral-500">
          <span className="flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            {formatDate()}
          </span>
          {meeting.participantCount > 0 && (
            <span className="flex items-center gap-1">
              <Users className="w-3 h-3" />
              {meeting.participantCount} participants
            </span>
          )}
        </div>
      </div>

      {/* Summary Content */}
      {isProcessing ? (
        <div className="flex items-center gap-2 text-amber-400 text-sm bg-amber-900/20 rounded-lg p-3">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>This meeting is still being processed. Summary will be available soon.</span>
        </div>
      ) : meeting.brief ? (
        <div
          className={cn(
            "bg-neutral-800/50 rounded-lg p-3",
            "prose prose-sm prose-invert max-w-none text-neutral-300",
            "[&_p]:text-sm [&_p]:mb-2 [&_p:last-child]:mb-0 [&_p]:leading-relaxed",
            "[&_ul]:list-disc [&_ul]:pl-4 [&_ul]:mb-2 [&_ul]:text-sm",
            "[&_ol]:list-decimal [&_ol]:pl-4 [&_ol]:mb-2 [&_ol]:text-sm",
            "[&_li]:mb-1 [&_li]:text-neutral-300",
            "[&_strong]:font-semibold [&_strong]:text-white",
            "[&_h1]:text-base [&_h1]:font-semibold [&_h1]:text-white [&_h1]:mb-2",
            "[&_h2]:text-sm [&_h2]:font-semibold [&_h2]:text-white [&_h2]:mb-2",
            "[&_h3]:text-sm [&_h3]:font-medium [&_h3]:text-neutral-200 [&_h3]:mb-1"
          )}
        >
          <Streamdown>{meeting.brief}</Streamdown>
        </div>
      ) : (
        <div className="text-sm text-neutral-500 bg-neutral-800/50 rounded-lg p-3">
          No summary available for this meeting.
        </div>
      )}

      {/* View Details Button */}
      {onViewMeeting && (
        <motion.button
          type="button"
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.99 }}
          onClick={() => onViewMeeting(meeting.id)}
          className="w-full mt-3 flex items-center justify-center gap-2 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 transition-colors text-sm text-neutral-300"
        >
          <span>View Full Meeting</span>
          <ChevronRight className="w-4 h-4" />
        </motion.button>
      )}
    </motion.div>
  );
}
