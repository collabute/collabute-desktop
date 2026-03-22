import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { ArrowRight01Icon, User02Icon, Video01Icon } from "@hugeicons/core-free-icons";
import { motion } from "framer-motion";
import type { MeetingArtifactData } from "../types";
import { cn } from "../../../lib/utils";
import { DateBadge } from "../../ui/date-badge";

interface MeetingsCardProps {
  meetings: MeetingArtifactData[];
  onViewMeeting?: (meetingId: string) => void;
}

const STATUS_STYLES: Record<string, { text: string; label: string }> = {
  COMPLETED: { text: "text-emerald-400", label: "Completed" },
  PROCESSING: { text: "text-orange-400", label: "Processing" },
  IN_PROGRESS: { text: "text-sky-400", label: "Live" },
  SCHEDULED: { text: "text-muted-foreground", label: "Scheduled" },
  FAILED: { text: "text-red-400", label: "Failed" },
};

export function MeetingsCard({ meetings, onViewMeeting }: MeetingsCardProps) {
  const formatTimeAgo = (meeting: MeetingArtifactData): string => {
    const date =
      meeting.actualStart || meeting.scheduledStart || meeting.createdAt;
    const d = new Date(date);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays}d ago`;

    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  if (meetings.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="bg-card rounded-xl p-4 border border-border"
      >
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
          <HugeiconsIcon icon={Video01Icon} className="shrink-0 transition-colors" />
          <span>Recent Meetings</span>
        </div>
        <p className="text-sm text-muted-foreground">No meetings found.</p>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="bg-card rounded-xl p-4 border border-border my-3"
    >
      <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
        <HugeiconsIcon icon={Video01Icon} className="shrink-0 transition-colors" />
        <span>Recent Meetings</span>
        <span className="ml-auto bg-muted px-1.5 py-0.5 rounded text-muted-foreground">
          {meetings.length}
        </span>
      </div>

      <div className="space-y-2">
        {meetings.map((meeting, index) => {
          const statusStyle =
            STATUS_STYLES[meeting.status] || STATUS_STYLES.SCHEDULED;
          const meetingDate =
            meeting.actualStart || meeting.scheduledStart || meeting.createdAt;

          return (
            <motion.button
              key={meeting.id}
              type="button"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2, delay: index * 0.05 }}
              onClick={() => onViewMeeting?.(meeting.id)}
              className="w-full flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-muted/60 transition-colors text-left group"
            >
              {/* Date Badge */}
              <DateBadge date={meetingDate} />

              {/* Content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-[13px] font-medium text-foreground truncate">
                    {meeting.title || "Untitled Meeting"}
                  </p>
                  <span
                    className={cn(
                      "text-[10px] font-medium shrink-0",
                      statusStyle.text
                    )}
                  >
                    {statusStyle.label}
                  </span>
                </div>

                <div className="flex items-center gap-2 mt-0.5 text-[11px] text-muted-foreground">
                  <span>{formatTimeAgo(meeting)}</span>

                  {meeting.participantCount > 0 && (
                    <span className="flex items-center gap-1">
                      <HugeiconsIcon icon={User02Icon} className="shrink-0 transition-colors" />
                      {meeting.participantCount}
                    </span>
                  )}
                </div>
              </div>

              <HugeiconsIcon icon={ArrowRight01Icon} className="shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
            </motion.button>
          );
        })}
      </div>
    </motion.div>
  );
}
