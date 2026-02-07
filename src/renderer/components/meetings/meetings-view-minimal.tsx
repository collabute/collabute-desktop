import { useEffect, useState, useRef, useMemo } from "react";
import { Loader2, Calendar, Clock, Folder } from "lucide-react";
import { cn } from "../../lib/utils";
import { DateBadge } from "../ui/date-badge";
import { FolderPicker } from "../folders";
import {
  useFolders,
  useItemFolderIds,
  useToggleItemFolder,
  useMeetings,
  usePrefetchMeeting,
} from "../../hooks";
import type { MeetingListItem, MeetingStatus } from "../../../shared/types";
import { trackEvent } from "../../lib/analytics/tracker";
import { MEETING_LIBRARY_EVENTS } from "../../lib/analytics/events";

interface MeetingsViewMinimalProps {
  onSelectMeeting: (meetingId: string) => void;
  searchQuery?: string;
}

const ITEMS_PER_LOAD = 5;

// Status categories
const RECENT_STATUSES: MeetingStatus[] = ["COMPLETED", "PROCESSING", "FAILED"];
const UPCOMING_STATUSES: MeetingStatus[] = ["SCHEDULED", "IN_PROGRESS"];

export function MeetingsViewMinimal({
  onSelectMeeting,
  searchQuery = "",
}: MeetingsViewMinimalProps) {
  const [recentLimit, setRecentLimit] = useState(ITEMS_PER_LOAD);
  const [upcomingLimit, setUpcomingLimit] = useState(ITEMS_PER_LOAD);

  // Use cached meeting data with stale-while-revalidate
  const { data, isLoading } = useMeetings();
  const allMeetings = data?.meetings ?? [];

  // Track meeting library viewed
  useEffect(() => {
    trackEvent(MEETING_LIBRARY_EVENTS.VIEWED, {
      hasSearchQuery: !!searchQuery.trim(),
      meetingCount: allMeetings.length,
    });
  }, [searchQuery, allMeetings.length]);

  // Reset limits when search changes
  useEffect(() => {
    setRecentLimit(ITEMS_PER_LOAD);
    setUpcomingLimit(ITEMS_PER_LOAD);
  }, [searchQuery]);

  // Filter and categorize meetings
  const { recentMeetings, upcomingMeetings, totalRecent, totalUpcoming } =
    useMemo(() => {
      let filtered = allMeetings;

      // Apply search filter
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        filtered = filtered.filter(
          (m) =>
            m.title?.toLowerCase().includes(query) ||
            m.id.toLowerCase().includes(query)
        );
      }

      // Split into recent and upcoming
      const recent = filtered
        .filter((m) => RECENT_STATUSES.includes(m.status))
        .sort((a, b) => {
          const dateA = new Date(
            a.actualEnd || a.actualStart || a.createdAt
          ).getTime();
          const dateB = new Date(
            b.actualEnd || b.actualStart || b.createdAt
          ).getTime();
          return dateB - dateA; // Most recent first
        });

      const upcoming = filtered
        .filter((m) => UPCOMING_STATUSES.includes(m.status))
        .sort((a, b) => {
          const dateA = new Date(a.scheduledStart || a.createdAt).getTime();
          const dateB = new Date(b.scheduledStart || b.createdAt).getTime();
          return dateA - dateB; // Soonest first
        });

      return {
        recentMeetings: recent.slice(0, recentLimit),
        upcomingMeetings: upcoming.slice(0, upcomingLimit),
        totalRecent: recent.length,
        totalUpcoming: upcoming.length,
      };
    }, [allMeetings, searchQuery, recentLimit, upcomingLimit]);

  const hasMoreRecent = recentLimit < totalRecent;
  const hasMoreUpcoming = upcomingLimit < totalUpcoming;
  const totalCount = totalRecent + totalUpcoming;

  const handleLoadMoreRecent = () => {
    setRecentLimit((prev) => prev + ITEMS_PER_LOAD);
  };

  const handleLoadMoreUpcoming = () => {
    setUpcomingLimit((prev) => prev + ITEMS_PER_LOAD);
  };

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Content */}
      <div className="flex-1 overflow-y-auto px-6 py-6">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">
              Loading meetings...
            </p>
          </div>
        ) : totalCount === 0 ? (
          <EmptyState searchQuery={searchQuery} />
        ) : (
          <div className="max-w-3xl mx-auto space-y-8">
            {/* Upcoming Meetings Section */}
            {upcomingMeetings.length > 0 && (
              <section>
                <h2 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3">
                  Upcoming
                </h2>
                <div className="space-y-1">
                  {upcomingMeetings.map((meeting) => (
                    <MeetingCardMinimal
                      key={meeting.id}
                      meeting={meeting}
                      onClick={() => {
                        trackEvent(MEETING_LIBRARY_EVENTS.MEETING_CLICKED, {
                          meetingId: meeting.id,
                          section: "upcoming",
                        });
                        onSelectMeeting(meeting.id);
                      }}
                    />
                  ))}
                </div>
                {hasMoreUpcoming && (
                  <button
                    type="button"
                    onClick={handleLoadMoreUpcoming}
                    className="mt-3 w-full py-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Load more ({totalUpcoming - upcomingLimit} remaining)
                  </button>
                )}
              </section>
            )}

            {/* Recent Meetings Section */}
            {recentMeetings.length > 0 && (
              <section>
                <h2 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3">
                  Recent
                </h2>
                <div className="space-y-1">
                  {recentMeetings.map((meeting) => (
                    <MeetingCardMinimal
                      key={meeting.id}
                      meeting={meeting}
                      onClick={() => {
                        trackEvent(MEETING_LIBRARY_EVENTS.MEETING_CLICKED, {
                          meetingId: meeting.id,
                          section: "recent",
                        });
                        onSelectMeeting(meeting.id);
                      }}
                    />
                  ))}
                </div>
                {hasMoreRecent && (
                  <button
                    type="button"
                    onClick={handleLoadMoreRecent}
                    className="mt-3 w-full py-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Load more ({totalRecent - recentLimit} remaining)
                  </button>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// Minimal meeting card
function MeetingCardMinimal({
  meeting,
  onClick,
}: {
  meeting: MeetingListItem;
  onClick: () => void;
}) {
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const folderButtonRef = useRef<HTMLButtonElement>(null);

  const { data: folders = [] } = useFolders();
  const { data: meetingFolderIds = [] } = useItemFolderIds(
    "meeting",
    meeting.id
  );
  const toggleFolder = useToggleItemFolder();
  const prefetchMeeting = usePrefetchMeeting();

  const duration = formatDuration(meeting.actualStart, meeting.actualEnd);
  const meetingDate =
    meeting.actualStart || meeting.scheduledStart || meeting.createdAt;
  const timeAgo = meeting.actualEnd
    ? formatRelativeTime(meeting.actualEnd)
    : meeting.createdAt
      ? formatRelativeTime(meeting.createdAt)
      : "";

  const handleFolderClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowFolderPicker(true);
  };

  const handleToggleFolder = (folderId: string, isSelected: boolean) => {
    toggleFolder.mutate({
      folderId,
      itemType: "meeting",
      itemId: meeting.id,
      isSelected,
    });
  };

  const firstFolder = folders.find((f) => meetingFolderIds.includes(f.id));
  const isInFolder = meetingFolderIds.length > 0;

  return (
    <div className="relative group">
      <button
        type="button"
        onClick={onClick}
        onMouseEnter={() => prefetchMeeting(meeting.id)}
        className={cn(
          "w-full text-left px-3 py-2.5 rounded-lg",
          "hover:bg-muted/60 transition-colors",
          "focus:outline-none focus:ring-1 focus:ring-ring"
        )}
      >
        <div className="flex items-center gap-3">
          {/* Date Badge */}
          {meetingDate && <DateBadge date={meetingDate} />}

          {/* Content */}
          <div className="flex-1 min-w-0">
            <h3 className="text-[13px] font-medium text-foreground truncate">
              {meeting.title ?? "Untitled Meeting"}
            </h3>
            <div className="flex items-center gap-2 mt-0.5 text-[11px] text-muted-foreground">
              {timeAgo && <span>{timeAgo}</span>}
              {duration && (
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {duration}
                </span>
              )}
            </div>
          </div>

          {/* Right: folder */}
          <button
            ref={folderButtonRef}
            type="button"
            onClick={handleFolderClick}
            className={cn(
              "p-1 rounded transition-opacity shrink-0",
              isInFolder
                ? "opacity-100"
                : "text-accent hover:text-accent/90 opacity-0 group-hover:opacity-100"
            )}
            style={
              isInFolder && firstFolder
                ? { color: firstFolder.color }
                : undefined
            }
          >
            {isInFolder ? (
              <Folder
                className="w-3.5 h-3.5"
                fill="currentColor"
                strokeWidth={0}
              />
            ) : (
              <Folder className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </button>

      <FolderPicker
        folders={folders}
        selectedFolderIds={meetingFolderIds}
        onToggleFolder={handleToggleFolder}
        isOpen={showFolderPicker}
        onClose={() => setShowFolderPicker(false)}
        anchorRef={folderButtonRef}
      />
    </div>
  );
}

function EmptyState({ searchQuery }: { searchQuery: string }) {
  const message = searchQuery.trim()
    ? `No meetings found for "${searchQuery}"`
    : "No meetings yet. Start a recording to create your first meeting.";

  return (
    <div className="flex flex-col items-center justify-center py-16">
      <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
        <Calendar className="w-8 h-8 text-muted-foreground" />
      </div>
      <h3 className="text-lg font-medium text-foreground mb-1">No meetings</h3>
      <p className="text-sm text-muted-foreground text-center max-w-sm">
        {message}
      </p>
    </div>
  );
}

// Helper functions
function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatDuration(
  startStr: string | null,
  endStr: string | null
): string {
  if (!startStr || !endStr) return "";

  const start = new Date(startStr);
  const end = new Date(endStr);
  const diffMs = end.getTime() - start.getTime();
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 60) return `${diffMins}m`;
  const hours = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}
