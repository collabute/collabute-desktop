import { LoadingState } from "@renderer/components/ui/loading-state";
import { Calendar01Icon } from "@hugeicons/core-free-icons";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { EmptyState } from "@renderer/components/ui/empty-state";
import { PageScrollLayout } from "@renderer/components/layout/page-container";
import { Button } from "@renderer/components/ui/button";
import {
  useMeetings,
  usePendingSuggestionCountsByMeeting,
} from "@renderer/hooks";
import { useTeamMembers } from "@renderer/features/settings/hooks/use-team-queries";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { MEETING_LIBRARY_EVENTS } from "@renderer/lib/analytics/events";
import { useCalendarEvents } from "@renderer/features/meetings/hooks/use-calendar-queries";
import { enrichMeetingListItemWithTeamAvatars } from "@renderer/features/meetings/lib/upcoming-meeting";
import {
  MeetingLibraryGridHeader,
  MeetingLibraryRow,
} from "./meeting-library-row";
import { DeleteMeetingDialog } from "./delete-meeting-dialog";
import {
  MeetingsActiveFilterPills,
  MeetingsListControls,
} from "./meetings-list-controls";
import {
  applyMeetingFiltersAndSort,
  applyPendingSuggestionCounts,
  buildMeetingLabelOptions,
  buildMeetingParticipantOptions,
  type MeetingAdvancedFilters,
  type MeetingDateFilter,
  type MeetingSortOption,
  type MeetingTaskFilter,
} from "./meetings-listing";
import type { MeetingListItem } from "@shared/types";

interface MeetingsViewMinimalProps {
  onSelectMeeting: (meetingId: string) => void;
  searchQuery?: string;
}

const ITEMS_PER_LOAD = 8;
const EMPTY_MEETING_FILTERS: MeetingAdvancedFilters = {
  labels: [],
  participants: [],
  date: "all",
  task: "all",
};

const DATE_FILTER_LABELS: Record<MeetingDateFilter, string> = {
  all: "All dates",
  today: "Today",
  last_7_days: "Last 7 days",
  last_30_days: "Last 30 days",
  upcoming: "Upcoming only",
};

const TASK_FILTER_LABELS: Record<MeetingTaskFilter, string> = {
  all: "All meetings",
  with_tasks: "With tasks",
  without_tasks: "Without tasks",
};

export function MeetingsViewMinimal({
  onSelectMeeting,
  searchQuery = "",
}: MeetingsViewMinimalProps) {
  const localSearchInputRef = useRef<HTMLInputElement>(null);

  const [recentLimit, setRecentLimit] = useState(ITEMS_PER_LOAD);
  const [upcomingLimit, setUpcomingLimit] = useState(ITEMS_PER_LOAD);
  const [flatLimit, setFlatLimit] = useState(ITEMS_PER_LOAD);
  const [sort, setSort] = useState<MeetingSortOption>("smart");
  const [filters, setFilters] = useState<MeetingAdvancedFilters>(
    EMPTY_MEETING_FILTERS
  );
  const [localSearch, setLocalSearch] = useState("");
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [meetingPendingDeletion, setMeetingPendingDeletion] =
    useState<MeetingListItem | null>(null);

  const { data, isLoading, isError, refetch } = useMeetings();
  const { data: pendingSuggestionCounts } =
    usePendingSuggestionCountsByMeeting();
  const { data: teamMembers = [] } = useTeamMembers();
  const { data: calendarEvents = [] } = useCalendarEvents(168);
  const allMeetings = data?.meetings ?? [];
  const meetingsWithPendingSuggestionCounts = useMemo(
    () =>
      pendingSuggestionCounts
        ? applyPendingSuggestionCounts(allMeetings, pendingSuggestionCounts)
        : allMeetings,
    [allMeetings, pendingSuggestionCounts]
  );

  const prepByCalendarEventId = useMemo(() => {
    const prep = new Map<string, NonNullable<MeetingListItem["prep"]>>();
    for (const event of calendarEvents) {
      if (event.prep) prep.set(event.id, event.prep);
    }
    return prep;
  }, [calendarEvents]);

  const enrichMeeting = useCallback(
    (meeting: MeetingListItem) => {
      const withAvatars = enrichMeetingListItemWithTeamAvatars(
        meeting,
        teamMembers
      );
      const prep = meeting.externalId
        ? prepByCalendarEventId.get(meeting.externalId)
        : undefined;
      return prep ? { ...withAvatars, prep } : withAvatars;
    },
    [prepByCalendarEventId, teamMembers]
  );

  const combinedSearchQuery = useMemo(() => {
    const tokens = [searchQuery.trim(), localSearch.trim()].filter(Boolean);
    return tokens.join(" ");
  }, [searchQuery, localSearch]);

  useEffect(() => {
    trackEvent(MEETING_LIBRARY_EVENTS.VIEWED, {
      hasSearchQuery: Boolean(combinedSearchQuery),
      meetingCount: allMeetings.length,
    });
  }, [combinedSearchQuery, allMeetings.length]);

  useEffect(() => {
    setRecentLimit(ITEMS_PER_LOAD);
    setUpcomingLimit(ITEMS_PER_LOAD);
    setFlatLimit(ITEMS_PER_LOAD);
  }, [combinedSearchQuery, sort, filters]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60 * 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  const labelOptions = useMemo(
    () => buildMeetingLabelOptions(meetingsWithPendingSuggestionCounts),
    [meetingsWithPendingSuggestionCounts]
  );
  const participantOptions = useMemo(
    () => buildMeetingParticipantOptions(meetingsWithPendingSuggestionCounts),
    [meetingsWithPendingSuggestionCounts]
  );
  const labelMap = useMemo(
    () => new Map(labelOptions.map((option) => [option.value, option.label])),
    [labelOptions]
  );
  const participantMap = useMemo(
    () =>
      new Map(participantOptions.map((option) => [option.value, option.label])),
    [participantOptions]
  );

  const listing = useMemo(
    () =>
      applyMeetingFiltersAndSort(meetingsWithPendingSuggestionCounts, {
        searchQuery: combinedSearchQuery,
        sort,
        filters,
        nowMs,
      }),
    [
      meetingsWithPendingSuggestionCounts,
      combinedSearchQuery,
      sort,
      filters,
      nowMs,
    ]
  );

  const visibleUpcoming = listing.upcoming.slice(0, upcomingLimit);
  const visibleRecent = listing.recent.slice(0, recentLimit);
  const visibleFlat = listing.flat.slice(0, flatLimit);

  const hasMoreUpcoming = listing.upcoming.length > visibleUpcoming.length;
  const hasMoreRecent = listing.recent.length > visibleRecent.length;
  const hasMoreFlat = listing.flat.length > visibleFlat.length;
  const visibleCount =
    listing.mode === "smart"
      ? visibleUpcoming.length + visibleRecent.length
      : visibleFlat.length;
  const shouldShowCountSummary = listing.total > visibleCount;

  const activeFilterPills = useMemo(
    () => [
      ...(filters.date !== "all"
        ? [
            {
              key: "date",
              label: `Date: ${DATE_FILTER_LABELS[filters.date]}`,
              onRemove: () =>
                setFilters((previous) => ({ ...previous, date: "all" })),
            },
          ]
        : []),
      ...(filters.task !== "all"
        ? [
            {
              key: "task",
              label: `Tasks: ${TASK_FILTER_LABELS[filters.task]}`,
              onRemove: () =>
                setFilters((previous) => ({ ...previous, task: "all" })),
            },
          ]
        : []),
      ...filters.labels.map((label) => ({
        key: `label-${label}`,
        label: labelMap.get(label) ?? label,
        onRemove: () =>
          setFilters((previous) => ({
            ...previous,
            labels: previous.labels.filter((item) => item !== label),
          })),
      })),
      ...filters.participants.map((participant) => ({
        key: `participant-${participant}`,
        label: `Participant: ${participantMap.get(participant) ?? participant}`,
        onRemove: () =>
          setFilters((previous) => ({
            ...previous,
            participants: previous.participants.filter(
              (item) => item !== participant
            ),
          })),
      })),
    ],
    [filters, labelMap, participantMap]
  );

  const clearAllFilters = () => {
    setFilters({
      labels: [],
      participants: [],
      date: "all",
      task: "all",
    });
  };

  return (
    <PageScrollLayout contentClassName="max-w-7xl">
      <div className="space-y-3">
        <MeetingsListControls
          sort={sort}
          onSortChange={setSort}
          filters={filters}
          onFiltersChange={setFilters}
          labelOptions={labelOptions}
          participantOptions={participantOptions}
          localSearch={localSearch}
          onLocalSearchChange={setLocalSearch}
          isSearchExpanded={isSearchExpanded}
          onSearchExpandedChange={setIsSearchExpanded}
          searchInputRef={localSearchInputRef}
        />
        <MeetingsActiveFilterPills
          pills={activeFilterPills}
          onClearAll={clearAllFilters}
        />
      </div>

      <div>
        {isLoading ? (
          <LoadingState label="Loading your meetings…" />
        ) : isError && allMeetings.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16">
            <p className="text-sm text-muted-foreground">
              Your meetings could not be loaded. Try again.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => void refetch()}
            >
              Retry
            </Button>
          </div>
        ) : listing.total === 0 ? (
          <MeetingsEmptyState searchQuery={combinedSearchQuery} />
        ) : listing.mode === "smart" ? (
          <div className="w-full space-y-8">
            {visibleUpcoming.length > 0 && (
              <section>
                <div className="mb-3 flex items-baseline justify-between">
                  <h2 className="text-label">Upcoming</h2>
                  {visibleRecent.length === 0 && shouldShowCountSummary && (
                    <span
                      className="text-[11px] text-muted-foreground"
                      aria-live="polite"
                    >
                      Showing {visibleCount} of {listing.total} meetings
                    </span>
                  )}
                </div>
                <MeetingLibraryGridHeader />
                <div className="space-y-0.5">
                  {visibleUpcoming.map((meeting) => (
                    <MeetingLibraryRow
                      key={meeting.id}
                      meeting={enrichMeeting(meeting)}
                      isTaskCountKnown={pendingSuggestionCounts !== undefined}
                      onDelete={
                        meeting.viewerAccess.canDelete
                          ? () => setMeetingPendingDeletion(meeting)
                          : undefined
                      }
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
                    onClick={() => setUpcomingLimit(listing.upcoming.length)}
                    className="mt-3 w-full py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    Show all ({listing.upcoming.length - visibleUpcoming.length}{" "}
                    remaining)
                  </button>
                )}
              </section>
            )}

            {visibleRecent.length > 0 && (
              <section>
                <div className="mb-3 flex items-baseline justify-between">
                  <h2 className="text-label">Recent</h2>
                  {shouldShowCountSummary && (
                    <span
                      className="text-[11px] text-muted-foreground"
                      aria-live="polite"
                    >
                      Showing {visibleCount} of {listing.total} meetings
                    </span>
                  )}
                </div>
                <MeetingLibraryGridHeader />
                <div className="space-y-0.5">
                  {visibleRecent.map((meeting) => (
                    <MeetingLibraryRow
                      key={meeting.id}
                      meeting={enrichMeeting(meeting)}
                      isTaskCountKnown={pendingSuggestionCounts !== undefined}
                      onDelete={
                        meeting.viewerAccess.canDelete
                          ? () => setMeetingPendingDeletion(meeting)
                          : undefined
                      }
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
                    onClick={() => setRecentLimit(listing.recent.length)}
                    className="mt-3 w-full py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    Show all ({listing.recent.length - visibleRecent.length}{" "}
                    remaining)
                  </button>
                )}
              </section>
            )}
          </div>
        ) : (
          <section className="w-full">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-label">
                {sort === "newest" ? "Newest first" : "Oldest first"}
              </h2>
              {shouldShowCountSummary && (
                <span
                  className="text-[11px] text-muted-foreground"
                  aria-live="polite"
                >
                  Showing {visibleCount} of {listing.total} meetings
                </span>
              )}
            </div>
            <MeetingLibraryGridHeader />
            <div className="space-y-0.5">
              {visibleFlat.map((meeting) => (
                <MeetingLibraryRow
                  key={meeting.id}
                  meeting={enrichMeeting(meeting)}
                  isTaskCountKnown={pendingSuggestionCounts !== undefined}
                  onDelete={
                    meeting.viewerAccess.canDelete
                      ? () => setMeetingPendingDeletion(meeting)
                      : undefined
                  }
                  onClick={() => {
                    trackEvent(MEETING_LIBRARY_EVENTS.MEETING_CLICKED, {
                      meetingId: meeting.id,
                      section: "sorted",
                    });
                    onSelectMeeting(meeting.id);
                  }}
                />
              ))}
            </div>
            {hasMoreFlat && (
              <button
                type="button"
                onClick={() => setFlatLimit(listing.flat.length)}
                className="mt-3 w-full py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                Show all ({listing.flat.length - visibleFlat.length} remaining)
              </button>
            )}
          </section>
        )}
      </div>

      {meetingPendingDeletion && (
        <DeleteMeetingDialog
          meetingId={meetingPendingDeletion.id}
          meetingTitle={meetingPendingDeletion.title}
          open
          onOpenChange={(open) => {
            if (!open) setMeetingPendingDeletion(null);
          }}
        />
      )}
    </PageScrollLayout>
  );
}

function MeetingsEmptyState({ searchQuery }: { searchQuery: string }) {
  const description = searchQuery.trim()
    ? `No meetings found for "${searchQuery}"`
    : "No meetings yet. Start a recording to create your first meeting.";

  return (
    <EmptyState
      icon={Calendar01Icon}
      title="No meetings"
      description={description}
    />
  );
}
