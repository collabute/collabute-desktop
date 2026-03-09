import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarIcon, SpinnerIcon } from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { EmptyState } from "../ui/empty-state";
import { calendarKeys, getMeetingsListError, meetingKeys, useMeetingsLibrary, type MeetingsLibraryItem } from "../../hooks";
import { trackEvent } from "../../lib/analytics/tracker";
import { MEETING_LIBRARY_EVENTS } from "../../lib/analytics/events";
import { MeetingCardMinimal } from "./meeting-card-minimal";
import { Badge } from "../ui/badge";
import { toast } from "../../lib/toast";
import { MeetingsActiveFilterPills, MeetingsListControls } from "./meetings-list-controls";
import {
  applyMeetingFiltersAndSort,
  buildMeetingLabelOptions,
  buildMeetingParticipantOptions,
  type MeetingAdvancedFilters,
  type MeetingDateFilter,
  type MeetingSortOption,
  type MeetingTaskFilter,
} from "./meetings-listing";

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
  const [filters, setFilters] = useState<MeetingAdvancedFilters>(EMPTY_MEETING_FILTERS);
  const [localSearch, setLocalSearch] = useState("");
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [openingItemId, setOpeningItemId] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const { data, error, isLoading, isFetching } = useMeetingsLibrary();
  const allMeetings = data?.meetings ?? [];
  const meetingsError = getMeetingsListError(error);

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

  const labelOptions = useMemo(() => buildMeetingLabelOptions(allMeetings), [allMeetings]);
  const participantOptions = useMemo(
    () => buildMeetingParticipantOptions(allMeetings),
    [allMeetings]
  );
  const labelMap = useMemo(
    () => new Map(labelOptions.map((option) => [option.value, option.label])),
    [labelOptions]
  );
  const participantMap = useMemo(
    () => new Map(participantOptions.map((option) => [option.value, option.label])),
    [participantOptions]
  );

  const listing = useMemo(
    () =>
      applyMeetingFiltersAndSort(allMeetings, {
        searchQuery: combinedSearchQuery,
        sort,
        filters,
        nowMs,
      }),
    [allMeetings, combinedSearchQuery, sort, filters, nowMs]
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

  const openMeetingItem = async (meeting: MeetingsLibraryItem) => {
    if (meeting.origin === "meeting") {
      onSelectMeeting(meeting.id);
      return;
    }

    const event = meeting.calendarEvent;
    if (!event) {
      toast.error("Could not open this calendar event.");
      return;
    }

    setOpeningItemId(meeting.id);
    try {
      const response = await window.collabute.meetings.ensureFromCalendarEvent({
        eventId: event.id,
        title: event.title,
        startTime: event.startTime,
        meetingUrl: event.meetingUrl,
      });
      await Promise.allSettled([
        queryClient.invalidateQueries({ queryKey: meetingKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: calendarKeys.all }),
      ]);
      onSelectMeeting(response.meetingId);
    } catch (error) {
      console.error("[MeetingsViewMinimal] Failed to ensure meeting record:", error);
      toast.error("Could not open meeting details. Please try again.");
    } finally {
      setOpeningItemId((current) => (current === meeting.id ? null : current));
    }
  };

  return (
    <div className="flex h-full flex-col bg-background">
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

      <div className="flex-1 overflow-y-auto px-2 py-4">
        {meetingsError && (
          <div className="mb-4 rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
            {meetingsError.message}
            {allMeetings.length > 0 ? " Showing your last synced meetings." : ""}
          </div>
        )}
        {isLoading && allMeetings.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16">
            <SpinnerIcon className="h-8 w-8 animate-spin text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">Loading meetings...</p>
          </div>
        ) : meetingsError && allMeetings.length === 0 ? (
          <MeetingsErrorState message={meetingsError.message} />
        ) : listing.total === 0 ? (
          <MeetingsEmptyState searchQuery={combinedSearchQuery} />
        ) : listing.mode === "smart" ? (
          <div className="w-full space-y-8">
            {visibleUpcoming.length > 0 && (
              <section>
                <h2 className="text-label mb-3">Upcoming</h2>
                <div className="space-y-0.5">
                  {visibleUpcoming.map((meeting) => (
                    <MeetingCardMinimal
                      key={meeting.id}
                      meeting={meeting}
                      className="border-none"
                      metadataOverride={
                        meeting.origin === "calendar_event" ? (
                          <SyntheticMeetingMetadata meeting={meeting} />
                        ) : undefined
                      }
                      onClick={() => {
                        trackEvent(MEETING_LIBRARY_EVENTS.MEETING_CLICKED, {
                          meetingId: meeting.id,
                          section: "upcoming",
                          origin: meeting.origin,
                        });
                        void openMeetingItem(meeting);
                      }}
                      inlineActions={
                        openingItemId === meeting.id ? (
                          <SpinnerIcon className="h-4 w-4 animate-spin text-muted-foreground" />
                        ) : undefined
                      }
                      showFolderControl={meeting.origin === "meeting"}
                    />
                  ))}
                </div>
                {hasMoreUpcoming && (
                  <button
                    type="button"
                    onClick={() => setUpcomingLimit(listing.upcoming.length)}
                    className="mt-3 w-full py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    Show all ({listing.upcoming.length - visibleUpcoming.length} remaining)
                  </button>
                )}
              </section>
            )}

            {visibleRecent.length > 0 && (
              <section>
                <h2 className="text-label mb-3">Recent</h2>
                <div className="space-y-0.5">
                  {visibleRecent.map((meeting) => (
                    <MeetingCardMinimal
                      key={meeting.id}
                      meeting={meeting}
                      className="border-none"
                      onClick={() => {
                        trackEvent(MEETING_LIBRARY_EVENTS.MEETING_CLICKED, {
                          meetingId: meeting.id,
                          section: "recent",
                          origin: meeting.origin,
                        });
                        void openMeetingItem(meeting);
                      }}
                      inlineActions={
                        openingItemId === meeting.id ? (
                          <SpinnerIcon className="h-4 w-4 animate-spin text-muted-foreground" />
                        ) : undefined
                      }
                      showFolderControl={meeting.origin === "meeting"}
                    />
                  ))}
                </div>
                {hasMoreRecent && (
                  <button
                    type="button"
                    onClick={() => setRecentLimit(listing.recent.length)}
                    className="mt-3 w-full py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    Show all ({listing.recent.length - visibleRecent.length} remaining)
                  </button>
                )}
              </section>
            )}

            {shouldShowCountSummary && (
              <p
                className="pt-1 text-center text-[11px] text-muted-foreground"
                aria-live="polite"
              >
                Showing {visibleCount} of {listing.total} meetings
              </p>
            )}
            {isFetching && !isLoading && (
              <p className="text-center text-[11px] text-muted-foreground">
                Refreshing meetings...
              </p>
            )}
          </div>
        ) : (
          <section className="w-full">
            <h2 className="text-label mb-3">
              {sort === "newest" ? "Newest first" : "Oldest first"}
            </h2>
            <div className="space-y-0.5">
              {visibleFlat.map((meeting) => (
                <MeetingCardMinimal
                  key={meeting.id}
                  meeting={meeting}
                  className="border-none"
                  metadataOverride={
                    meeting.origin === "calendar_event" ? (
                      <SyntheticMeetingMetadata meeting={meeting} />
                    ) : undefined
                  }
                  onClick={() => {
                    trackEvent(MEETING_LIBRARY_EVENTS.MEETING_CLICKED, {
                      meetingId: meeting.id,
                      section: "sorted",
                      origin: meeting.origin,
                    });
                    void openMeetingItem(meeting);
                  }}
                  inlineActions={
                    openingItemId === meeting.id ? (
                      <SpinnerIcon className="h-4 w-4 animate-spin text-muted-foreground" />
                    ) : undefined
                  }
                  showFolderControl={meeting.origin === "meeting"}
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
            {shouldShowCountSummary && (
              <p
                className="pt-3 text-center text-[11px] text-muted-foreground"
                aria-live="polite"
              >
                Showing {visibleCount} of {listing.total} meetings
              </p>
            )}
            {isFetching && !isLoading && (
              <p className="pt-2 text-center text-[11px] text-muted-foreground">
                Refreshing meetings...
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function MeetingsEmptyState({ searchQuery }: { searchQuery: string }) {
  const description = searchQuery.trim()
    ? `No meetings found for "${searchQuery}"`
    : "No meetings yet. Start a recording to create your first meeting.";

  return <EmptyState icon={CalendarIcon} title="No meetings" description={description} />;
}

function MeetingsErrorState({ message }: { message: string }) {
  return (
    <EmptyState
      icon={CalendarIcon}
      title="Unable to load meetings"
      description={message}
    />
  );
}

function SyntheticMeetingMetadata({ meeting }: { meeting: MeetingsLibraryItem }) {
  const event = meeting.calendarEvent;
  const startLabel = formatSyntheticMeetingTime(event?.startTime ?? meeting.scheduledStart);

  return (
    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
      <Badge
        variant="outline"
        className="h-4 rounded-full border-sky-500/30 bg-sky-500/5 px-1.5 text-[9px] font-medium text-sky-300"
      >
        Calendar
      </Badge>
      {startLabel && <span>{startLabel}</span>}
      <span>
        {meeting.participantCount} participant{meeting.participantCount === 1 ? "" : "s"}
      </span>
      <span>Open to create notes</span>
    </div>
  );
}

function formatSyntheticMeetingTime(dateValue: string | null | undefined): string {
  if (!dateValue) return "";
  const date = new Date(dateValue);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const isTomorrow = date.toDateString() === tomorrow.toDateString();

  const time = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  if (isToday) return `Today ${time}`;
  if (isTomorrow) return `Tomorrow ${time}`;
  return `${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })} ${time}`;
}
