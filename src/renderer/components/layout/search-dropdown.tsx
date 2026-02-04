import { useEffect, useRef, useMemo, type RefObject } from "react";
import { MagnifyingGlass, Clock } from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { DateBadge } from "../ui/date-badge";
import { useMeetings } from "../../hooks";
import type { MeetingListItem } from "../../../shared/types";
import { trackSearchAction } from "../../lib/analytics/helpers";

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
        const dateA = new Date(a.actualEnd || a.actualStart || a.createdAt).getTime();
        const dateB = new Date(b.actualEnd || b.actualStart || b.createdAt).getTime();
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
      className="absolute top-full left-0 right-0 mt-1 bg-neutral-900 border border-neutral-800 rounded-lg shadow-xl z-50 overflow-hidden"
    >
      {isLoading ? (
        <LoadingSkeleton />
      ) : displayedResults.length === 0 ? (
        <EmptyState query={query} />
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
            <div className="border-t border-neutral-800 p-2">
              <button
                type="button"
                onClick={handleViewAll}
                className="w-full py-2 text-sm text-amber-400 hover:text-amber-300 transition-colors"
              >
                View all {totalResults} results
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
  const meetingDate = meeting.actualStart || meeting.scheduledStart || meeting.createdAt;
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
        "text-left hover:bg-neutral-800/50 transition-colors",
        "focus:outline-none focus:bg-neutral-800/50"
      )}
    >
      {meetingDate && <DateBadge date={meetingDate} className="w-8 h-8" />}
      <div className="flex-1 min-w-0">
        <p className="text-sm text-neutral-200 truncate">
          {meeting.title ?? "Untitled Meeting"}
        </p>
        {timeAgo && (
          <p className="text-[11px] text-neutral-500 flex items-center gap-1">
            <Clock size={10} weight="bold" />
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
          <div className="w-8 h-8 rounded bg-neutral-800" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3.5 bg-neutral-800 rounded w-3/4" />
            <div className="h-2.5 bg-neutral-800 rounded w-1/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

function EmptyState({ query }: { query: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-8 px-4">
      <div className="w-10 h-10 rounded-full bg-neutral-800 flex items-center justify-center mb-2">
        <MagnifyingGlass size={18} weight="bold" className="text-neutral-600" />
      </div>
      <p className="text-sm text-neutral-400 text-center">No meetings found</p>
      <p className="text-xs text-neutral-500 text-center mt-0.5">
        No results for "{query}"
      </p>
    </div>
  );
}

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
