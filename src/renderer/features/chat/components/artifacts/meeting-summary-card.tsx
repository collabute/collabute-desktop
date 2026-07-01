import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { ArrowRight01Icon, Calendar01Icon, File01Icon, LinerIcon, User02Icon } from "@hugeicons/core-free-icons";
import { motion } from "framer-motion";
import { Streamdown } from "streamdown";
import { code } from "@streamdown/code";
import { STREAMDOWN_LINK_SAFETY } from "@renderer/lib/streamdown-link-safety";
import type { MeetingSummaryArtifactData } from "@renderer/features/chat/components/types";
import { cn } from "@renderer/lib/utils";
import { useTheme } from "@renderer/lib/theme/theme-provider";

interface MeetingSummaryCardProps {
  meeting: MeetingSummaryArtifactData;
  onViewMeeting?: (meetingId: string) => void;
}

const STATUS_STYLES: Record<
  string,
  { bg: string; text: string; label: string }
> = {
  COMPLETED: {
    bg: "bg-emerald-600/20",
    text: "text-emerald-400",
    label: "Completed",
  },
  PROCESSING: { bg: "bg-accent/20", text: "text-accent", label: "Processing" },
  IN_PROGRESS: {
    bg: "bg-accent/20",
    text: "text-accent",
    label: "In Progress",
  },
  SCHEDULED: {
    bg: "bg-muted/60",
    text: "text-muted-foreground",
    label: "Scheduled",
  },
  FAILED: { bg: "bg-red-600/20", text: "text-red-400", label: "Failed" },
};

export function MeetingSummaryCard({
  meeting,
  onViewMeeting,
}: MeetingSummaryCardProps) {
  const { resolvedTheme } = useTheme();
  const formatDate = (): string => {
    const date =
      meeting.actualStart || meeting.scheduledStart || meeting.createdAt;
    if (!date) return "Unknown date";

    const d = new Date(date);
    const now = new Date();

    const isToday = d.toDateString() === now.toDateString();
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const isYesterday = d.toDateString() === yesterday.toDateString();

    const timeStr = d.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });

    if (isToday) return `Today at ${timeStr}`;
    if (isYesterday) return `Yesterday at ${timeStr}`;

    return d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const statusStyle = STATUS_STYLES[meeting.status] || STATUS_STYLES.SCHEDULED;
  const isProcessing = meeting.status === "PROCESSING";

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="bg-card rounded-xl p-4 border border-border"
    >
      {/* Header */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
        <HugeiconsIcon icon={File01Icon} className="shrink-0 transition-colors" />
        <span>Meeting Summary</span>
      </div>

      {/* Meeting Info */}
      <div className="mb-4">
        <div className="flex items-center gap-2 mb-2">
          <h3 className="text-sm font-medium text-foreground">
            {meeting.title || "Untitled Meeting"}
          </h3>
          <span
            className={cn(
              "px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0",
              statusStyle.bg,
              statusStyle.text
            )}
          >
            {statusStyle.label}
          </span>
        </div>

        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <HugeiconsIcon icon={Calendar01Icon} className="shrink-0 transition-colors" />
            {formatDate()}
          </span>
          {meeting.participantCount > 0 && (
            <span className="flex items-center gap-1">
              <HugeiconsIcon icon={User02Icon} className="shrink-0 transition-colors" />
              {meeting.participantCount} participants
            </span>
          )}
        </div>
      </div>

      {/* Summary Content */}
      {isProcessing ? (
        <div className="flex items-center gap-2 text-accent text-sm bg-accent/10 rounded-lg p-3">
          <HugeiconsIcon icon={LinerIcon} className="animate-spin shrink-0" />
          <span>
            This meeting is still being processed. Summary will be available
            soon.
          </span>
        </div>
      ) : meeting.brief ? (
        <div
          className={cn(
            "bg-muted/60 rounded-lg p-3",
            "prose prose-sm max-w-none text-foreground",
            resolvedTheme === "dark" && "prose-invert"
          )}
        >
          <Streamdown
            mode="static"
            plugins={{ code }}
            linkSafety={STREAMDOWN_LINK_SAFETY}
          >
            {meeting.brief}
          </Streamdown>
        </div>
      ) : (
        <div className="text-sm text-muted-foreground bg-muted/60 rounded-lg p-3">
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
          className="w-full mt-3 flex items-center justify-center gap-2 py-2 rounded-lg bg-muted hover:bg-muted/80 transition-colors text-sm text-foreground"
        >
          <span>View Full Meeting</span>
          <HugeiconsIcon icon={ArrowRight01Icon} className="shrink-0 transition-colors" />
        </motion.button>
      )}
    </motion.div>
  );
}
