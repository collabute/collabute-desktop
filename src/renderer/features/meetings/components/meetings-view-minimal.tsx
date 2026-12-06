import { createNumberFormat, getIntlLocale, t } from "@renderer/lib/i18n";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
  type CSSProperties,
  type ReactNode,
} from "react";
import { PageScrollLayout } from "@renderer/components/layout/page-container";
import { useMeetings } from "@renderer/hooks";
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
  buildMeetingLabelOptions,
  buildMeetingParticipantOptions,
  isListableMeeting,
  type MeetingAdvancedFilters,
  type MeetingDateFilter,
  type MeetingSortOption,
  type MeetingTaskFilter,
} from "./meetings-listing";
import type { MeetingListItem, RecordingStatus } from "@shared/types";
import { StartNoteTakerButton } from "./start-note-taker-button";

interface MeetingsViewMinimalProps {
  onSelectMeeting: (meetingId: string) => void;
  searchQuery?: string;
  recordingStatus?: RecordingStatus;
  onStartRecording?: () => Promise<unknown> | void;
  onOpenLiveMeeting?: () => void;
  /** False while the list sits hidden under an open meeting. */
  isActive?: boolean;
}

const ITEMS_PER_LOAD = 8;
const EMPTY_MEETING_FILTERS: MeetingAdvancedFilters = {
  labels: [],
  participants: [],
  date: "all",
  task: "all",
};

const DATE_FILTER_LABELS: Record<MeetingDateFilter, string> = {
  all: t("All dates"),
  today: t("Today"),
  last_7_days: t("Last 7 days"),
  last_30_days: t("Last 30 days"),
  upcoming: t("Upcoming only"),
};

const TASK_FILTER_LABELS: Record<MeetingTaskFilter, string> = {
  all: t("All meetings"),
  with_tasks: t("With tasks"),
  without_tasks: t("Without tasks"),
};

export function MeetingsViewMinimal({
  onSelectMeeting,
  searchQuery = "",
  recordingStatus = "idle",
  onStartRecording,
  onOpenLiveMeeting,
  isActive = true,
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
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [meetingPendingDeletion, setMeetingPendingDeletion] =
    useState<MeetingListItem | null>(null);

  const { data, isLoading, isError, refetch } = useMeetings();
  const { data: teamMembers = [] } = useTeamMembers();
  const { data: calendarEvents = [] } = useCalendarEvents(168);
  const allMeetings = useMemo(
    () =>
      (data?.meetings ?? []).filter((meeting) =>
        isListableMeeting(meeting, nowMs)
      ),
    [data?.meetings, nowMs]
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

  // Counted only while the list is on screen; it stays mounted (hidden)
  // under an open meeting, and Back counts as a view again.
  useEffect(() => {
    if (!isActive) return;
    trackEvent(MEETING_LIBRARY_EVENTS.VIEWED, {
      hasSearchQuery: Boolean(combinedSearchQuery),
      meetingCount: allMeetings.length,
    });
  }, [combinedSearchQuery, allMeetings.length, isActive]);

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

  const headline = useMemo(
    () => summarizeMeetings(allMeetings, nowMs),
    [allMeetings, nowMs]
  );

  const labelOptions = useMemo(
    () => buildMeetingLabelOptions(allMeetings),
    [allMeetings]
  );
  const participantOptions = useMemo(
    () => buildMeetingParticipantOptions(allMeetings),
    [allMeetings]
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
              label: t("Date: {value}", {
                value: DATE_FILTER_LABELS[filters.date],
              }),
              onRemove: () =>
                setFilters((previous) => ({ ...previous, date: "all" })),
            },
          ]
        : []),
      ...(filters.task !== "all"
        ? [
            {
              key: "task",
              label: t("Tasks: {value}", {
                value: TASK_FILTER_LABELS[filters.task],
              }),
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
        label: t("Participant: {name}", {
          name: participantMap.get(participant) ?? participant,
        }),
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

  const countSummary = shouldShowCountSummary
    ? t("{visible} of {total}", { visible: visibleCount, total: listing.total })
    : null;
  const nextUpcomingId = visibleUpcoming[0]?.id;

  const renderRows = (
    meetings: MeetingListItem[],
    section: "upcoming" | "recent" | "sorted"
  ) =>
    meetings.map((meeting, index) => (
      <MeetingLibraryRow
        key={meeting.id}
        meeting={enrichMeeting(meeting)}
        highlighted={section === "upcoming" && meeting.id === nextUpcomingId}
        showDate={
          index === 0 ||
          localDayKey(meetings[index - 1]) !== localDayKey(meeting)
        }
        nowMs={nowMs}
        onDelete={
          meeting.viewerAccess.canDelete
            ? () => setMeetingPendingDeletion(meeting)
            : undefined
        }
        onClick={() => {
          trackEvent(MEETING_LIBRARY_EVENTS.MEETING_CLICKED, {
            meetingId: meeting.id,
            section,
          });
          onSelectMeeting(meeting.id);
        }}
      />
    ));

  return (
    <PageScrollLayout contentClassName="max-w-[1120px] pt-10 sm:pt-12 space-y-0 pb-16">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <h1 className="headline-arrive font-display text-[38px] leading-[1.02] tracking-[-0.03em] text-foreground">
            {t("Meetings.")}
            <em className="block font-light italic">
              {t("Everything that was said.")}
            </em>
          </h1>
          {headline ? (
            <p className="headline-arrive-sub mt-3 text-[13.5px] text-muted-foreground">
              {headline}
            </p>
          ) : null}
        </div>
        {onStartRecording ? (
          <StartNoteTakerButton
            recordingStatus={recordingStatus}
            onStart={() => {
              trackEvent(MEETING_LIBRARY_EVENTS.START_NOTE_TAKER_CLICKED);
              return onStartRecording();
            }}
            onOpenLive={onOpenLiveMeeting}
          />
        ) : null}
      </header>

      <div
        className="home-rise mt-8 space-y-3"
        style={{ "--home-rise-delay": "220ms" } as CSSProperties}
      >
        <MeetingsListControls
          sort={sort}
          onSortChange={setSort}
          filters={filters}
          onFiltersChange={setFilters}
          labelOptions={labelOptions}
          participantOptions={participantOptions}
          localSearch={localSearch}
          onLocalSearchChange={setLocalSearch}
          searchInputRef={localSearchInputRef}
        />
        <MeetingsActiveFilterPills
          pills={activeFilterPills}
          onClearAll={clearAllFilters}
        />
      </div>

      <div
        className="home-rise mt-9"
        style={{ "--home-rise-delay": "300ms" } as CSSProperties}
      >
        {isLoading ? (
          <MeetingsSkeleton />
        ) : isError && allMeetings.length === 0 ? (
          <MeetingsMessage
            title={t("Couldn't load your meetings.")}
            body={t("Check your connection, then try again.")}
            action={
              <button
                type="button"
                onClick={() => void refetch()}
                className="mt-5 inline-flex h-8 items-center rounded-full border border-border px-4 text-[12.5px] font-medium text-foreground transition-colors hover:border-foreground/25"
              >
                {t("Try again")}
              </button>
            }
          />
        ) : listing.total === 0 ? (
          <MeetingsEmptyState
            searchQuery={combinedSearchQuery}
            hasMeetings={allMeetings.length > 0}
          />
        ) : listing.mode === "smart" ? (
          <div className="w-full space-y-10">
            {visibleUpcoming.length > 0 && (
              <MeetingsSection
                title={t("Up next")}
                count={listing.upcoming.length}
                summary={visibleRecent.length === 0 ? countSummary : null}
                remaining={
                  hasMoreUpcoming
                    ? listing.upcoming.length - visibleUpcoming.length
                    : 0
                }
                onShowAll={() => setUpcomingLimit(listing.upcoming.length)}
              >
                {renderRows(visibleUpcoming, "upcoming")}
              </MeetingsSection>
            )}

            {visibleRecent.length > 0 && (
              <MeetingsSection
                title={t("Recent")}
                count={listing.recent.length}
                summary={countSummary}
                remaining={
                  hasMoreRecent
                    ? listing.recent.length - visibleRecent.length
                    : 0
                }
                onShowAll={() => setRecentLimit(listing.recent.length)}
              >
                {renderRows(visibleRecent, "recent")}
              </MeetingsSection>
            )}
          </div>
        ) : (
          <MeetingsSection
            title={sort === "newest" ? t("Newest first") : t("Oldest first")}
            count={listing.total}
            summary={countSummary}
            remaining={
              hasMoreFlat ? listing.flat.length - visibleFlat.length : 0
            }
            onShowAll={() => setFlatLimit(listing.flat.length)}
          >
            {renderRows(visibleFlat, "sorted")}
          </MeetingsSection>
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

function MeetingsSection({
  title,
  count,
  summary,
  remaining,
  onShowAll,
  children,
}: {
  title: string;
  count: number;
  summary: string | null;
  remaining: number;
  onShowAll: () => void;
  children: ReactNode;
}) {
  return (
    <section aria-label={title}>
      <div className="mb-3 flex items-baseline justify-between px-3">
        <h2 className="text-eyebrow text-foreground">{title}</h2>
        <span
          className="font-mono text-caption text-muted-foreground"
          aria-live="polite"
        >
          {summary ?? COUNT_FORMAT.format(count)}
        </span>
      </div>
      <MeetingLibraryGridHeader />
      <div>{children}</div>
      {remaining > 0 && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={onShowAll}
            className="inline-flex h-8 items-center rounded-full border border-border px-4 text-[12.5px] font-medium text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground"
          >
            {t("Show {count} more", { count: remaining })}
          </button>
        </div>
      )}
    </section>
  );
}

function MeetingsSkeleton() {
  return (
    <div aria-label={t("Loading your meetings")} className="space-y-1">
      <div className="mb-5 h-2.5 w-24 rounded-full ui-skeleton" />
      {[0, 1, 2, 3, 4].map((row) => (
        <div
          key={row}
          className="flex items-center gap-5 border-b border-border px-3 py-3.5"
        >
          <span className="h-9 w-8 rounded-[8px] ui-skeleton" />
          <span className="flex-1 space-y-2">
            <span className="block h-3 w-2/5 rounded-full ui-skeleton" />
            <span className="block h-2.5 w-1/4 rounded-full ui-skeleton" />
          </span>
          <span className="hidden h-6 w-24 rounded-full ui-skeleton md:block" />
        </div>
      ))}
    </div>
  );
}

function MeetingsMessage({
  title,
  body,
  action,
}: {
  title: ReactNode;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-20 text-center">
      <p className="font-display text-[26px] leading-tight tracking-[-0.02em] text-foreground">
        {title}
      </p>
      <p className="mt-2 max-w-sm text-small leading-5 text-muted-foreground">
        {body}
      </p>
      {action}
    </div>
  );
}

function localDayKey(meeting: MeetingListItem): string {
  const date = new Date(
    meeting.actualStart || meeting.scheduledStart || meeting.createdAt
  );
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

const MONTH_NAME = new Intl.DateTimeFormat(getIntlLocale(), { month: "long" });
const COUNT_FORMAT = createNumberFormat();

/** "142 meetings · 38 hours remembered this month", from recorded time only. */
export function summarizeMeetings(
  meetings: MeetingListItem[],
  nowMs: number
): string | null {
  if (meetings.length === 0) return null;
  const now = new Date(nowMs);
  let minutes = 0;
  for (const meeting of meetings) {
    if (!meeting.actualStart || !meeting.actualEnd) continue;
    const start = new Date(meeting.actualStart);
    if (
      start.getFullYear() !== now.getFullYear() ||
      start.getMonth() !== now.getMonth()
    ) {
      continue;
    }
    const span = Date.parse(meeting.actualEnd) - start.getTime();
    if (span > 0) minutes += span / 60000;
  }

  const total =
    meetings.length === 1
      ? t("1 meeting")
      : t("{count} meetings", { count: meetings.length });
  if (minutes < 1) return total;
  const hours = Math.round(minutes / 60);
  const recorded =
    hours >= 1
      ? hours === 1
        ? t("1 hour")
        : t("{count} hours", { count: hours })
      : t("{count} minutes", { count: Math.round(minutes) });
  return t("{total} · {recorded} remembered in {month}", {
    total,
    recorded,
    month: MONTH_NAME.format(now),
  });
}

function MeetingsEmptyState({
  searchQuery,
  hasMeetings,
}: {
  searchQuery: string;
  hasMeetings: boolean;
}) {
  if (searchQuery.trim()) {
    return (
      <MeetingsMessage
        title={withPlaceholder(
          t("Nothing matches “{query}”."),
          "{query}",
          <em className="font-light" dir="auto">
            {searchQuery.trim()}
          </em>
        )}
        body={t("Try a name, a company or a word someone said.")}
      />
    );
  }

  if (hasMeetings) {
    return (
      <MeetingsMessage
        title={t("No meetings fit these filters.")}
        body={t("Clear a filter or two to see more.")}
      />
    );
  }

  return (
    <MeetingsMessage
      title={withEmphasis(t("Nothing recorded *yet.*"))}
      body={t(
        "Start a recording on your next call. Notes, decisions and follow-ups land here when it ends."
      )}
    />
  );
}

/** Renders `text` with `token` replaced by `node`, e.g. an italic search term. */
function withPlaceholder(
  text: string,
  token: string,
  node: ReactNode
): ReactNode {
  const [before, after = ""] = text.split(token);
  return (
    <>
      {before}
      {node}
      {after}
    </>
  );
}

/** "Nothing recorded *yet.*" → the starred part in a light italic. */
function withEmphasis(text: string): ReactNode {
  const [before, emphasis, after = ""] = text.split("*");
  if (emphasis === undefined) return text;
  return (
    <>
      {before}
      <em className="font-light">{emphasis}</em>
      {after}
    </>
  );
}
