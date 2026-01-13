import { motion } from 'framer-motion';
import { Video, ChevronRight, Clock, Users, FileText } from 'lucide-react';
import type { MeetingArtifactData } from '../types';
import { cn } from '../../../lib/utils';

interface MeetingsCardProps {
  meetings: MeetingArtifactData[];
  onViewMeeting?: (meetingId: string) => void;
}

const STATUS_STYLES: Record<string, { bg: string; text: string; label: string }> = {
  COMPLETED: { bg: 'bg-emerald-600/20', text: 'text-emerald-400', label: 'Completed' },
  PROCESSING: { bg: 'bg-amber-600/20', text: 'text-amber-400', label: 'Processing' },
  IN_PROGRESS: { bg: 'bg-blue-600/20', text: 'text-blue-400', label: 'In Progress' },
  SCHEDULED: { bg: 'bg-neutral-600/20', text: 'text-neutral-400', label: 'Scheduled' },
  FAILED: { bg: 'bg-red-600/20', text: 'text-red-400', label: 'Failed' },
};

export function MeetingsCard({ meetings, onViewMeeting }: MeetingsCardProps) {
  const formatMeetingDate = (meeting: MeetingArtifactData): string => {
    const date = meeting.actualStart || meeting.scheduledStart || meeting.createdAt;
    const d = new Date(date);
    const now = new Date();

    const isToday = d.toDateString() === now.toDateString();
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const isYesterday = d.toDateString() === yesterday.toDateString();

    if (isToday) return 'Today';
    if (isYesterday) return 'Yesterday';

    return d.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  };

  const formatDuration = (meeting: MeetingArtifactData): string | null => {
    if (!meeting.actualStart) return null;
    // Duration would need actualEnd which we don't have in this data structure
    // For now, we'll skip showing duration
    return null;
  };

  if (meetings.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
        className="bg-neutral-900/80 rounded-xl p-4 border border-neutral-800"
      >
        <div className="flex items-center gap-2 text-xs text-neutral-500 mb-2">
          <Video className="w-3.5 h-3.5" />
          <span>Recent Meetings</span>
        </div>
        <p className="text-sm text-neutral-400">No meetings found.</p>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="bg-neutral-900/80 rounded-xl p-4 border border-neutral-800"
    >
      <div className="flex items-center gap-2 text-xs text-neutral-500 mb-3">
        <Video className="w-3.5 h-3.5" />
        <span>Recent Meetings</span>
        <span className="ml-auto bg-neutral-800 px-1.5 py-0.5 rounded text-neutral-400">
          {meetings.length}
        </span>
      </div>

      <div className="space-y-2">
        {meetings.map((meeting, index) => {
          const statusStyle = STATUS_STYLES[meeting.status] || STATUS_STYLES.SCHEDULED;

          return (
            <motion.button
              key={meeting.id}
              type="button"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2, delay: index * 0.05 }}
              onClick={() => onViewMeeting?.(meeting.id)}
              className="w-full flex items-center justify-between gap-3 p-2.5 rounded-lg hover:bg-neutral-800/70 transition-colors text-left group"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-white truncate">
                    {meeting.title || 'Untitled Meeting'}
                  </p>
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

                <div className="flex items-center gap-3 mt-1 text-xs text-neutral-500">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {formatMeetingDate(meeting)}
                  </span>

                  {meeting.participantCount > 0 && (
                    <span className="flex items-center gap-1">
                      <Users className="w-3 h-3" />
                      {meeting.participantCount}
                    </span>
                  )}

                  {meeting.hasTranscription && (
                    <span className="flex items-center gap-1 text-emerald-500">
                      <FileText className="w-3 h-3" />
                      Transcript
                    </span>
                  )}
                </div>
              </div>

              <ChevronRight className="w-4 h-4 text-neutral-600 group-hover:text-neutral-400 transition-colors shrink-0" />
            </motion.button>
          );
        })}
      </div>
    </motion.div>
  );
}
