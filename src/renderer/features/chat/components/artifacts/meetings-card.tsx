import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  ArrowRight01Icon,
  Clock01Icon,
  User02Icon,
  Video01Icon,
} from "@hugeicons/core-free-icons";
import { motion } from "framer-motion";
import type { MeetingArtifactData } from "@renderer/features/chat/components/types";
import { cn } from "@renderer/lib/utils";
import {
  buildTranscriptFocusFromSearch,
  type TranscriptFocus,
} from "@renderer/features/meetings/lib/transcript-focus";

interface MeetingsCardProps {
  meetings: MeetingArtifactData[];
  toolName?: string;
  onViewMeeting?: (meetingId: string, transcriptFocus?: TranscriptFocus | null) => void;
}

const STATUS_PILL_STYLES: Record<string, { className: string; label: string }> = {
  COMPLETED: {
    className:
      "border-emerald-500/20 bg-emerald-500/10 text-emerald-400",
    label: "Completed",
  },
  PROCESSING: {
    className: "border-orange-500/20 bg-orange-500/10 text-orange-400",
    label: "Processing",
  },
  IN_PROGRESS: {
    className: "border-sky-500/20 bg-sky-500/10 text-sky-400",
    label: "Live",
  },
  SCHEDULED: {
    className: "border-border bg-muted/50 text-muted-foreground",
    label: "Scheduled",
  },
  FAILED: {
    className: "border-red-500/20 bg-red-500/10 text-red-400",
    label: "Failed",
  },
};

function getCardTitle(toolName?: string): string {
  if (toolName === "searchMeetings") return "Meeting search results";
  if (toolName === "getRecentMeetings") return "Recent meetings";
  return "Meetings";
}

function formatMeetingDate(date: string): { month: string; day: string } {
  const parsed = new Date(date);
  return {
    month: parsed.toLocaleDateString("en-US", { month: "short" }),
    day: parsed.getDate().toString(),
  };
}

function formatTimeAgo(meeting: MeetingArtifactData): string {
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
}

function renderSnippet(snippet: string, highlightText?: string | null) {
  const normalizedHighlight = highlightText?.trim();
  if (!normalizedHighlight) {
    return (
      <p className="mb-2 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
        {snippet}
      </p>
    );
  }

  const lowerSnippet = snippet.toLowerCase();
  const lowerHighlight = normalizedHighlight.toLowerCase();
  const matchIndex = lowerSnippet.indexOf(lowerHighlight);

  if (matchIndex === -1) {
    return (
      <p className="mb-2 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
        {snippet}
      </p>
    );
  }

  const before = snippet.slice(0, matchIndex);
  const match = snippet.slice(matchIndex, matchIndex + normalizedHighlight.length);
  const after = snippet.slice(matchIndex + normalizedHighlight.length);

  return (
    <p className="mb-2 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
      {before}
      <span className="bg-accent/10 px-0.5 text-foreground">{match}</span>
      {after}
    </p>
  );
}

export function MeetingsCard({
  meetings,
  toolName,
  onViewMeeting,
}: MeetingsCardProps) {
  const cardTitle = getCardTitle(toolName);

  const handleOpenMeeting = (meeting: MeetingArtifactData) => {
    const transcriptFocus = buildTranscriptFocusFromSearch(meeting);
    onViewMeeting?.(meeting.id, transcriptFocus);
  };

  if (meetings.length === 0) {
    return (
      <p className="px-2 text-[12px] text-muted-foreground">No meetings found.</p>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="w-full px-1"
    >
      <div className="mb-4 flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        <HugeiconsIcon icon={Video01Icon} size={14} className="shrink-0" />
        <span>{cardTitle}</span>
        <span className="ml-auto rounded border border-border bg-muted px-2 py-0.5 text-[10px] normal-case tracking-normal text-muted-foreground">
          {meetings.length} {meetings.length === 1 ? "match" : "matches"}
        </span>
      </div>

      <div className="divide-y divide-border/50">
        {meetings.map((meeting, index) => {
          const statusStyle =
            STATUS_PILL_STYLES[meeting.status] || STATUS_PILL_STYLES.SCHEDULED;
          const meetingDate =
            meeting.actualStart || meeting.scheduledStart || meeting.createdAt;
          const { month, day } = formatMeetingDate(meetingDate);
          const transcriptFocus = buildTranscriptFocusFromSearch(meeting);
          const extractedLabel =
            meeting.extractedItemType === "action"
              ? "Action item"
              : meeting.extractedItemType === "decision"
                ? "Decision"
                : transcriptFocus
                  ? "Transcript match"
                  : null;

          return (
            <motion.button
              key={meeting.id}
              type="button"
              initial={{ opacity: 0, y: 8, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                duration: 0.35,
                delay: index * 0.05,
                ease: [0.16, 1, 0.3, 1],
              }}
              onClick={() => handleOpenMeeting(meeting)}
              className="group flex w-full items-start gap-4 px-2 py-4 text-left transition-colors hover:bg-foreground/[0.03]"
            >
              <div className="flex h-11 w-10 shrink-0 flex-col items-center justify-center rounded-md border border-border bg-muted text-[10px] font-bold uppercase leading-tight">
                <span className="text-muted-foreground">{month}</span>
                <span className="text-[13px] text-foreground">{day}</span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="mb-0.5 flex items-center gap-2">
                  <h4 className="truncate text-[13px] font-medium text-foreground transition-colors group-hover:text-foreground">
                    {meeting.title || "Untitled Meeting"}
                  </h4>
                  <span
                    className={cn(
                      "shrink-0 rounded border px-1.5 py-0.5 text-[10px]",
                      statusStyle.className
                    )}
                  >
                    {statusStyle.label}
                  </span>
                </div>

                {meeting.snippet
                  ? renderSnippet(meeting.snippet, meeting.highlightText)
                  : null}

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <HugeiconsIcon icon={Clock01Icon} size={12} />
                    {formatTimeAgo(meeting)}
                  </span>

                  {meeting.participantCount > 0 ? (
                    <span className="inline-flex items-center gap-1">
                      <HugeiconsIcon icon={User02Icon} size={12} />
                      {meeting.participantCount}
                    </span>
                  ) : null}

                  {extractedLabel ? (
                    <span className="rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[10px] font-medium text-accent">
                      {extractedLabel}
                    </span>
                  ) : null}
                </div>
              </div>

              <HugeiconsIcon
                icon={ArrowRight01Icon}
                size={14}
                className="mt-1 shrink-0 text-border transition-colors group-hover:text-muted-foreground"
              />
            </motion.button>
          );
        })}
      </div>
    </motion.div>
  );
}
