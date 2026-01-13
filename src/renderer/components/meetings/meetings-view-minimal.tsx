import { useEffect, useState, useCallback, useRef } from "react";
import { Loader2, Calendar, ChevronDown, Clock, Users, FolderIcon } from "lucide-react";
import { cn } from "../../lib/utils";
import { FolderPicker } from "../folders";
import {
  useFolders,
  useItemFolderIds,
  useToggleItemFolder,
} from "../../hooks/use-folder-queries";
import type {
  MeetingListItem,
  MeetingListResponse,
  MeetingStatus,
} from "../../../shared/types";

interface MeetingsViewMinimalProps {
  onSelectMeeting: (meetingId: string) => void;
}

type StatusFilter = "all" | MeetingStatus;

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "COMPLETED", label: "Completed" },
  { value: "PROCESSING", label: "Processing" },
  { value: "IN_PROGRESS", label: "In Progress" },
];

export function MeetingsViewMinimal({
  onSelectMeeting,
}: MeetingsViewMinimalProps) {
  const [meetings, setMeetings] = useState<MeetingListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const fetchMeetings = useCallback(async () => {
    setIsLoading(true);
    try {
      const query = {
        page,
        limit: 20,
        ...(statusFilter !== "all" && { status: statusFilter }),
      };
      const response: MeetingListResponse =
        await window.collabute.meetings.list(query);
      setMeetings(response.meetings);
      setTotalPages(response.totalPages);
      setTotal(response.total);
    } catch (error) {
      console.error("[MeetingsView] Error fetching meetings:", error);
    } finally {
      setIsLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    fetchMeetings();
  }, [fetchMeetings]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter]);

  const selectedFilterLabel =
    STATUS_OPTIONS.find((o) => o.value === statusFilter)?.label ?? "All";

  return (
    <div className="flex flex-col h-full bg-neutral-950">
      {/* Drag region */}
      <div className="h-8 drag-region shrink-0" />

      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold text-white">Meetings</h1>
          {!isLoading && (
            <span className="text-sm text-neutral-500">
              {total} {total === 1 ? "meeting" : "meetings"}
            </span>
          )}
        </div>

        {/* Filter pills */}
        <div className="flex items-center gap-2">
          {STATUS_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setStatusFilter(option.value)}
              className={cn(
                "px-3 py-1.5 rounded-full text-sm transition-colors",
                statusFilter === option.value
                  ? "bg-blue-600 text-white"
                  : "bg-neutral-900 text-neutral-400 hover:text-white"
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-6 pb-6">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-neutral-500" />
            <p className="mt-3 text-sm text-neutral-500">Loading meetings...</p>
          </div>
        ) : meetings.length === 0 ? (
          <EmptyState statusFilter={statusFilter} />
        ) : (
          <div className="space-y-2 max-w-3xl mx-auto">
            {meetings.map((meeting) => (
              <MeetingCardMinimal
                key={meeting.id}
                meeting={meeting}
                onClick={() => onSelectMeeting(meeting.id)}
              />
            ))}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className={cn(
                    "px-3 py-1.5 text-sm rounded-full",
                    "bg-neutral-900 text-neutral-400 hover:text-white transition-colors",
                    page === 1 && "opacity-50 cursor-not-allowed"
                  )}
                >
                  Previous
                </button>
                <span className="text-sm text-neutral-500">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className={cn(
                    "px-3 py-1.5 text-sm rounded-full",
                    "bg-neutral-900 text-neutral-400 hover:text-white transition-colors",
                    page === totalPages && "opacity-50 cursor-not-allowed"
                  )}
                >
                  Next
                </button>
              </div>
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
  const { data: meetingFolderIds = [] } = useItemFolderIds("meeting", meeting.id);
  const toggleFolder = useToggleItemFolder();

  const statusConfig = getStatusConfig(meeting.status);
  const duration = formatDuration(meeting.actualStart, meeting.actualEnd);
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

  return (
    <div className="relative">
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "w-full text-left p-4 rounded-xl",
          "bg-neutral-900 hover:bg-neutral-800/80 transition-colors",
          "focus:outline-none focus:ring-2 focus:ring-blue-500/50"
        )}
      >
        <div className="flex items-center justify-between gap-4">
          {/* Left: Title and meta */}
          <div className="flex-1 min-w-0">
            <h3 className="font-medium text-white truncate">
              {meeting.title ?? "Untitled Meeting"}
            </h3>
            <div className="flex items-center gap-3 mt-1 text-xs text-neutral-500">
              {timeAgo && <span>{timeAgo}</span>}
              {duration && (
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {duration}
                </span>
              )}
              {meeting.participantCount > 0 && (
                <span className="flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  {meeting.participantCount}
                </span>
              )}
            </div>
          </div>

          {/* Right: Status and folder */}
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "px-2.5 py-1 rounded-full text-xs font-medium",
                statusConfig.className
              )}
            >
              {statusConfig.isLoading && (
                <Loader2 className="w-3 h-3 animate-spin inline mr-1" />
              )}
              {statusConfig.label}
            </span>
            <button
              ref={folderButtonRef}
              type="button"
              onClick={handleFolderClick}
              className={cn(
                "p-1.5 rounded-lg transition-colors",
                meetingFolderIds.length > 0
                  ? "text-blue-400 bg-blue-500/10"
                  : "text-neutral-600 hover:text-neutral-400 hover:bg-neutral-800"
              )}
            >
              <FolderIcon className="w-4 h-4" />
            </button>
          </div>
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

function EmptyState({ statusFilter }: { statusFilter: StatusFilter }) {
  const message =
    statusFilter === "all"
      ? "No meetings yet. Start a recording to create your first meeting."
      : `No ${statusFilter.toLowerCase().replace("_", " ")} meetings.`;

  return (
    <div className="flex flex-col items-center justify-center py-16">
      <div className="w-16 h-16 rounded-full bg-neutral-900 flex items-center justify-center mb-4">
        <Calendar className="w-8 h-8 text-neutral-600" />
      </div>
      <h3 className="text-lg font-medium text-white mb-1">No meetings</h3>
      <p className="text-sm text-neutral-500 text-center max-w-sm">{message}</p>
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

function getStatusConfig(status: MeetingStatus): {
  label: string;
  className: string;
  isLoading: boolean;
} {
  switch (status) {
    case "COMPLETED":
      return {
        label: "Completed",
        className: "bg-emerald-500/10 text-emerald-400",
        isLoading: false,
      };
    case "PROCESSING":
      return {
        label: "Processing",
        className: "bg-amber-500/10 text-amber-400",
        isLoading: true,
      };
    case "IN_PROGRESS":
      return {
        label: "Live",
        className: "bg-blue-500/10 text-blue-400",
        isLoading: false,
      };
    case "FAILED":
      return {
        label: "Failed",
        className: "bg-red-500/10 text-red-400",
        isLoading: false,
      };
    default:
      return {
        label: "Scheduled",
        className: "bg-neutral-800 text-neutral-400",
        isLoading: false,
      };
  }
}
