import { useEffect, useState, useMemo } from "react";
import {
  SpinnerIcon,
  CalendarIcon,
} from "@phosphor-icons/react";
import { EmptyState } from "../ui/empty-state";
import { useMeetings } from "../../hooks";
import type { MeetingListItem, MeetingStatus } from "../../../shared/types";
import { trackEvent } from "../../lib/analytics/tracker";
import { MEETING_LIBRARY_EVENTS } from "../../lib/analytics/events";
import { MeetingCardMinimal } from "./meeting-card-minimal";

interface MeetingsViewMinimalProps {
  onSelectMeeting: (meetingId: string) => void;
  searchQuery?: string;
}

const ITEMS_PER_LOAD = 5;
const UPCOMING_PAST_TOLERANCE_MS = 2 * 60 * 1000;

// Status categories
const RECENT_STATUSES: MeetingStatus[] = ["COMPLETED", "PROCESSING", "FAILED"];
const UPCOMING_STATUSES: MeetingStatus[] = ["SCHEDULED", "IN_PROGRESS"];

function toTimestamp(value: string | null | undefined): number | null {
  if (!value) return null;
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
}

function getUpcomingReferenceTime(meeting: MeetingListItem): number | null {
  return toTimestamp(meeting.actualStart) ?? toTimestamp(meeting.scheduledStart);
}

function getRecentReferenceTime(meeting: MeetingListItem): number {
  return (
    toTimestamp(meeting.actualEnd) ??
    toTimestamp(meeting.actualStart) ??
    toTimestamp(meeting.scheduledStart) ??
    toTimestamp(meeting.createdAt) ??
    0
  );
}

export function MeetingsViewMinimal({
  onSelectMeeting,
  searchQuery = "",
}: MeetingsViewMinimalProps) {
  const [recentLimit, setRecentLimit] = useState(ITEMS_PER_LOAD);
  const [upcomingLimit, setUpcomingLimit] = useState(ITEMS_PER_LOAD);
  const [nowMs, setNowMs] = useState(() => Date.now());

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

  // Keep time-based sections fresh even when query data is cached.
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60 * 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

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
      const isUpcomingMeeting = (meeting: MeetingListItem): boolean => {
        if (!UPCOMING_STATUSES.includes(meeting.status)) return false;

        const startTime = getUpcomingReferenceTime(meeting);
        if (startTime === null) return false;

        return startTime >= nowMs - UPCOMING_PAST_TOLERANCE_MS;
      };

      const upcoming = filtered
        .filter(isUpcomingMeeting)
        .sort((a, b) => {
          const dateA =
            getUpcomingReferenceTime(a) ?? getRecentReferenceTime(a);
          const dateB =
            getUpcomingReferenceTime(b) ?? getRecentReferenceTime(b);
          return dateA - dateB; // Soonest first
        });

      const recent = filtered
        .filter((m) => RECENT_STATUSES.includes(m.status) || !isUpcomingMeeting(m))
        .sort((a, b) => {
          const dateA = getRecentReferenceTime(a);
          const dateB = getRecentReferenceTime(b);
          return dateB - dateA; // Most recent first
        });

      return {
        recentMeetings: recent.slice(0, recentLimit),
        upcomingMeetings: upcoming.slice(0, upcomingLimit),
        totalRecent: recent.length,
        totalUpcoming: upcoming.length,
      };
    }, [allMeetings, searchQuery, recentLimit, upcomingLimit, nowMs]);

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
      <div className="flex-1 overflow-y-auto px-2 py-4">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16">
            <SpinnerIcon className="w-8 h-8 animate-spin text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">
              Loading meetings...
            </p>
          </div>
        ) : totalCount === 0 ? (
          <MeetingsEmptyState searchQuery={searchQuery} />
        ) : (
          <div className="w-full space-y-8">
            {/* Upcoming Meetings Section */}
            {upcomingMeetings.length > 0 && (
              <section>
                <h2 className="text-label mb-3">
                  Upcoming
                </h2>
                <div className="space-y-0.5">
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
                <h2 className="text-label mb-3">
                  Recent
                </h2>
                <div className="space-y-0.5">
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

function MeetingsEmptyState({ searchQuery }: { searchQuery: string }) {
  const description = searchQuery.trim()
    ? `No meetings found for "${searchQuery}"`
    : "No meetings yet. Start a recording to create your first meeting.";

  return (
    <EmptyState
      icon={CalendarIcon}
      title="No meetings"
      description={description}
    />
  );
}
