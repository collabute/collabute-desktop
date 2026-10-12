import { getIntlLocale, t } from "@renderer/lib/i18n";
import { HugeiconsIcon, MagnifyingGlassIcon } from "@renderer/lib/hugeicons";
import { Clock01Icon } from "@hugeicons/core-free-icons";
import { useEffect, useRef, useMemo, type RefObject } from "react";
import { cn } from "@renderer/lib/utils";
import { DateBadge } from "@renderer/components/ui/date-badge";
import { EmptyState } from "@renderer/components/ui/empty-state";
import { useMeetings } from "@renderer/hooks";
import type { MeetingListItem } from "@shared/types";
import { trackSearchAction } from "@renderer/lib/analytics/helpers";

interface SearchDropdownProps {
  query: string;
  isOpen: boolean;
  onClose: () => void;
  onSelectMeeting: (meetingId: string) => void;
  onViewAll: () => void;
  inputRef: RefObject<HTMLInputElement>;
}

const MAX_RESULTS = 5;

export function SearchDropdown({
  query,
  isOpen,
  onClose,
  onSelectMeeting,
  onViewAll,
  inputRef,
}: SearchDropdownProps) {
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Use shared cached meeting data (instant if already loaded by MeetingsView)
  const { data, isLoading } = useMeetings();
  const meetings = data?.meetings ?? [];

  // Filter meetings based on query
  const filteredMeetings = useMemo(() => {
    if (!query.trim()) return [];

    const normalizedQuery = query.toLowerCase();
    const results = meetings
      .filter(
        (m) =>
          m.title?.toLowerCase().includes(normalizedQuery) ||
          m.id.toLowerCase().includes(normalizedQuery)
      )
      .sort((a, b) => {
        const dateA = new Date(
          a.actualEnd || a.actualStart || a.createdAt
        ).getTime();
        const dateB = new Date(
          b.actualEnd || b.actualStart || b.createdAt
        ).getTime();
        return dateB - dateA;
      });

    // Track search query entered
    if (query.trim()) {
      trackSearchAction("QUERY_ENTERED", {
        query: query.trim(),
        resultCount: results.length,
      });
    }

    return results;
  }, [meetings, query]);

  const displayedResults = filteredMeetings.slice(0, MAX_RESULTS);
  const hasMore = filteredMeetings.length > MAX_RESULTS;
  const totalResults = filteredMeetings.length;

  // Close on click outside
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        inputRef.current &&
        !inputRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen, onClose, inputRef]);

  // Close on escape
  useEffect(() => {
    if (!isOpen) return;

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        inputRef.current?.blur();
      }
    };

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose, inputRef]);

  // Track search opened
  useEffect(() => {
    if (isOpen && query.trim()) {
      trackSearchAction("OPENED", {
        query: query.trim(),
        trigger: "user_input",
      });
    }
  }, [isOpen, query]);

  if (!isOpen || !query.trim()) return null;

  const handleSelectMeeting = (meetingId: string) => {
    trackSearchAction("RESULT_CLICKED", {
      query: query.trim(),
      resultCount: totalResults,
      meetingId,
    });
    onSelectMeeting(meetingId);
    onClose();
  };

  const handleViewAll = () => {
    trackSearchAction("RESULT_CLICKED", {
      query: query.trim(),
      resultCount: totalResults,
      action: "view_all",
    });
    onViewAll();
    onClose();
  };

  return (
    <div
      ref={dropdownRef}
      className="absolute top-full start-0 end-0 mt-1 bg-card border border-border rounded-lg shadow-xl z-50 overflow-hidden"
    >
      {isLoading ? (
        <LoadingSkeleton />
      ) : displayedResults.length === 0 ? (
        <SearchEmptyState query={query} />
      ) : (
        <>
          <div className="py-1">
            {displayedResults.map((meeting) => (
              <SearchResultItem
                key={meeting.id}
                meeting={meeting}
                onClick={() => handleSelectMeeting(meeting.id)}
              />
            ))}
          </div>

          {hasMore && (
            <div className="border-t border-border p-2">
              <button
                type="button"
                onClick={handleViewAll}
                className="w-full py-2 text-sm text-[var(--tone-sand)] hover:text-[var(--tone-sand)] transition-colors"
              >
                {t("View all {count} results", { count: totalResults })}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function SearchResultItem({
  meeting,
  onClick,
}: {
  meeting: MeetingListItem;
  onClick: () => void;
}) {
  const meetingDate =
    meeting.actualStart || meeting.scheduledStart || meeting.createdAt;
  const timeAgo = meeting.actualEnd
    ? formatRelativeTime(meeting.actualEnd)
    : meeting.createdAt
      ? formatRelativeTime(meeting.createdAt)
      : "";

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 px-3 py-2",
        "text-start hover:bg-muted/60 transition-colors",
        "focus:outline-none focus:bg-muted/60"
      )}
    >
      {meetingDate && <DateBadge date={meetingDate} className="w-8 h-8" />}
      <div className="flex-1 min-w-0">
        <p className="text-sm text-foreground truncate">
          <bdi>{meeting.title ?? t("Untitled meeting")}</bdi>
        </p>
        {timeAgo && (
          <p className="text-caption text-muted-foreground flex items-center gap-1">
            <HugeiconsIcon icon={Clock01Icon} size={10} weight="bold" />
            {timeAgo}
          </p>
        )}
      </div>
    </button>
  );
}

function LoadingSkeleton() {
  return (
    <div className="py-2 px-3 space-y-2">
      {[1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-3 animate-pulse">
          <div className="w-8 h-8 rounded bg-muted" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3.5 bg-muted rounded w-3/4" />
            <div className="h-2.5 bg-muted rounded w-1/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

function SearchEmptyState({ query }: { query: string }) {
  return (
    <EmptyState
      icon={MagnifyingGlassIcon}
      title={t("No meetings found")}
      description={t("No results for “{query}”", { query })}
      variant="compact"
    />
  );
}

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return t("Just now");
  if (diffMins < 60) return t("{count}m ago", { count: diffMins });
  if (diffHours < 24) return t("{count}h ago", { count: diffHours });
  if (diffDays === 1) return t("Yesterday");
  if (diffDays < 7) return t("{count}d ago", { count: diffDays });

  return date.toLocaleDateString(getIntlLocale(), {
    month: "short",
    day: "numeric",
  });
}
