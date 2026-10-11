import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Clock01Icon, Video02Icon } from "@hugeicons/core-free-icons";
import { useEffect, useMemo, useState } from "react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@renderer/components/ui/command";
import { DateBadge } from "@renderer/components/ui/date-badge";
import { useMeetings } from "@renderer/hooks";
import { trackSearchAction } from "@renderer/lib/analytics/helpers";

interface SearchCommandDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectMeeting: (meetingId: string) => void;
  onViewAll: () => void;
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

export function SearchCommandDialog({
  open,
  onOpenChange,
  onSelectMeeting,
  onViewAll,
}: SearchCommandDialogProps) {
  const [query, setQuery] = useState("");
  const { data, isLoading, isError, refetch } = useMeetings();
  const meetings = data?.meetings ?? [];

  useEffect(() => {
    if (open) {
      trackSearchAction("OPENED_FROM_DASHBOARD", { trigger: "search_icon" });
    } else {
      setQuery("");
    }
  }, [open]);

  const sortedMeetings = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return meetings
      .filter((meeting) => {
        if (!normalizedQuery) {
          return true;
        }

        return (
          meeting.title?.toLowerCase().includes(normalizedQuery) ||
          meeting.id.toLowerCase().includes(normalizedQuery)
        );
      })
      .sort((a, b) => {
        const dateA = new Date(
          a.actualEnd || a.actualStart || a.createdAt
        ).getTime();
        const dateB = new Date(
          b.actualEnd || b.actualStart || b.createdAt
        ).getTime();
        return dateB - dateA;
      });
  }, [meetings, query]);

  useEffect(() => {
    const trimmedQuery = query.trim();
    if (!open || !trimmedQuery) {
      return;
    }

    trackSearchAction("QUERY_ENTERED", {
      query: trimmedQuery,
      resultCount: sortedMeetings.length,
    });
  }, [open, query, sortedMeetings.length]);

  const handleSelect = (meetingId: string) => {
    trackSearchAction("RESULT_CLICKED", {
      query: query.trim(),
      resultCount: sortedMeetings.length,
      meetingId,
    });
    onSelectMeeting(meetingId);
    onOpenChange(false);
  };

  const handleViewAll = () => {
    trackSearchAction("RESULT_CLICKED", {
      query: query.trim(),
      resultCount: sortedMeetings.length,
      action: "view_all",
    });
    onViewAll();
    onOpenChange(false);
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput
        aria-label="Search meetings"
        placeholder="Search meetings…"
        value={query}
        onValueChange={setQuery}
      />
      <CommandList>
        {!isLoading && !isError && (
          <CommandEmpty>No matching meetings. Try another title.</CommandEmpty>
        )}
        {isError && !data && (
          <div role="alert" className="p-4 text-sm text-muted-foreground">
            Meetings could not be loaded.{" "}
            <button
              type="button"
              className="font-medium underline underline-offset-4"
              onClick={() => void refetch()}
            >
              Try again
            </button>
          </div>
        )}
        <CommandGroup heading="Meetings">
          {isLoading ? (
            <div
              role="status"
              className="py-6 text-center text-sm text-muted-foreground"
            >
              Loading your meetings…
            </div>
          ) : (
            sortedMeetings.slice(0, 10).map((meeting) => {
              const meetingDate =
                meeting.actualStart ||
                meeting.scheduledStart ||
                meeting.createdAt;
              const timeAgo = meeting.actualEnd
                ? formatRelativeTime(meeting.actualEnd)
                : meeting.createdAt
                  ? formatRelativeTime(meeting.createdAt)
                  : "";
              const title = meeting.title ?? "Untitled meeting";

              return (
                <CommandItem
                  key={meeting.id}
                  value={`${title} ${meeting.id}`}
                  onSelect={() => handleSelect(meeting.id)}
                >
                  {meetingDate && (
                    <DateBadge
                      date={meetingDate}
                      className="w-8 h-8 shrink-0"
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-foreground truncate">{title}</p>
                    {timeAgo && (
                      <p className="text-caption text-muted-foreground flex items-center gap-1">
                        <HugeiconsIcon icon={Clock01Icon} size={10} />
                        {timeAgo}
                      </p>
                    )}
                  </div>
                </CommandItem>
              );
            })
          )}
        </CommandGroup>
        {!isLoading && meetings.length > 0 && (
          <CommandItem
            onSelect={handleViewAll}
            className="text-muted-foreground"
          >
            <HugeiconsIcon icon={Video02Icon} size={16} />
            View all meetings
          </CommandItem>
        )}
      </CommandList>
    </CommandDialog>
  );
}
