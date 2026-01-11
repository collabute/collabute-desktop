import { useState, useRef } from "react";
import {
  Clock,
  Users,
  CheckSquare,
  Loader2,
  MoreVertical,
  Folder as FolderIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { FolderPicker } from "../folders";
import {
  useFolders,
  useItemFolderIds,
  useToggleItemFolder,
} from "../../hooks/use-folder-queries";
import type { MeetingListItem, MeetingStatus } from "../../../shared/types";

interface MeetingCardProps {
  meeting: MeetingListItem;
  onClick: () => void;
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

function formatDuration(startStr: string | null, endStr: string | null): string {
  if (!startStr || !endStr) return "";

  const start = new Date(startStr);
  const end = new Date(endStr);
  const diffMs = end.getTime() - start.getTime();
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 60) return `${diffMins} min`;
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
        className: "bg-green-500/10 text-green-400",
        isLoading: false,
      };
    case "PROCESSING":
      return {
        label: "Processing",
        className: "bg-yellow-500/10 text-yellow-400",
        isLoading: true,
      };
    case "IN_PROGRESS":
      return {
        label: "In Progress",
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
        className: "bg-muted text-muted-foreground",
        isLoading: false,
      };
  }
}

export function MeetingCard({ meeting, onClick }: MeetingCardProps) {
  const [showMenu, setShowMenu] = useState(false);
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  // TanStack Query hooks - no props needed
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

  const handleMenuClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowMenu(!showMenu);
  };

  const handleAddToFolder = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowMenu(false);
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
          "w-full text-left p-4 rounded-xl border border-border bg-card",
          "hover:bg-muted/50 transition-colors",
          "focus:outline-none focus:ring-2 focus:ring-primary/50"
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <h3 className="font-medium text-foreground truncate">
              {meeting.title ?? "Untitled Meeting"}
            </h3>

            <div className="flex items-center gap-3 mt-1.5 text-xs text-muted-foreground">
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
              {meeting.taskCount > 0 && (
                <span className="flex items-center gap-1">
                  <CheckSquare className="w-3 h-3" />
                  {meeting.taskCount}
                </span>
              )}
              {meetingFolderIds.length > 0 && (
                <span className="flex items-center gap-1">
                  <FolderIcon className="w-3 h-3" />
                  {meetingFolderIds.length}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-start gap-2">
            <div className="flex flex-col items-end gap-1.5">
              <span className="text-xs text-muted-foreground">{timeAgo}</span>
              <span
                className={cn(
                  "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium",
                  statusConfig.className
                )}
              >
                {statusConfig.isLoading && (
                  <Loader2 className="w-3 h-3 animate-spin" />
                )}
                {statusConfig.label}
              </span>
            </div>

            {/* Action Menu Button */}
            <button
              ref={menuButtonRef}
              type="button"
              onClick={handleMenuClick}
              className="p-1 text-muted-foreground hover:text-foreground hover:bg-muted rounded transition-colors"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>
        </div>
      </button>

      {/* Action Menu Dropdown */}
      {showMenu && (
        <div
          className="absolute right-0 top-12 z-40 w-44 bg-popover border border-border rounded-lg shadow-lg py-1"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={handleAddToFolder}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-muted transition-colors"
          >
            <FolderIcon className="w-4 h-4" />
            Add to folder
          </button>
        </div>
      )}

      {/* Folder Picker */}
      <FolderPicker
        folders={folders}
        selectedFolderIds={meetingFolderIds}
        onToggleFolder={handleToggleFolder}
        isOpen={showFolderPicker}
        onClose={() => setShowFolderPicker(false)}
        anchorRef={menuButtonRef}
      />

      {/* Click outside to close menu */}
      {showMenu && (
        <div
          className="fixed inset-0 z-30"
          onClick={() => setShowMenu(false)}
        />
      )}
    </div>
  );
}
