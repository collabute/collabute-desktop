import { useState, useRef } from "react";
import { ClockIcon, FolderIcon } from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { DateBadge } from "../ui/date-badge";
import { FolderPicker } from "../folders";
import {
  useFolders,
  useItemFolderIds,
  useToggleItemFolder,
} from "../../hooks/use-folder-queries";
import type { MeetingListItem } from "../../../shared/types";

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

function formatDuration(
  startStr: string | null,
  endStr: string | null
): string {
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

export function MeetingCard({ meeting, onClick }: MeetingCardProps) {
  const [showMenu, setShowMenu] = useState(false);
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  // TanStack Query hooks - no props needed
  const { data: folders = [] } = useFolders();
  const { data: meetingFolderIds = [] } = useItemFolderIds(
    "meeting",
    meeting.id
  );
  const toggleFolder = useToggleItemFolder();

  const duration = formatDuration(meeting.actualStart, meeting.actualEnd);
  const meetingDate =
    meeting.actualStart || meeting.scheduledStart || meeting.createdAt;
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

  const firstFolder = folders.find((f) => meetingFolderIds.includes(f.id));
  const isInFolder = meetingFolderIds.length > 0;

  return (
    <div className="relative group">
      <button
        type="button"
        onClick={onClick}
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
                  <ClockIcon size={12} weight="fill" />
                  {duration}
                </span>
              )}
            </div>
          </div>

          {/* Right side: Folder button */}
          <button
            ref={menuButtonRef}
            type="button"
            onClick={handleMenuClick}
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
            <FolderIcon size={14} weight={isInFolder ? "fill" : "regular"} />
          </button>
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
            <FolderIcon size={16} weight="fill" />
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
