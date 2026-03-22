import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Clock01Icon, Folder01Icon, User02Icon } from "@hugeicons/core-free-icons";
import { useState, useRef } from "react";
import { cn } from "../../lib/utils";
import { DateBadge } from "../ui/date-badge";
import { Badge } from "../ui/badge";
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
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const { data: folders = [] } = useFolders();
  const { data: meetingFolderIds = [] } = useItemFolderIds(
    "meeting",
    meeting.id
  );
  const toggleFolder = useToggleItemFolder();

  const duration = formatDuration(meeting.actualStart, meeting.actualEnd);
  const meetingDate =
    meeting.actualStart || meeting.scheduledStart || meeting.createdAt;
  const startTimeLabel = formatMeetingTime(
    meeting.actualStart || meeting.scheduledStart
  );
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

  const firstFolder = folders.find((f) => meetingFolderIds.includes(f.id));
  const isInFolder = meetingFolderIds.length > 0;
  const sharedBadgeLabel = getSharedBadgeLabel(meeting);

  return (
    <div className="relative group">
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "w-full text-left rounded-lg bg-transparent px-3 py-2.5",
          "transition-colors hover:bg-muted",
          "focus:outline-none focus:ring-1 focus:ring-ring"
        )}
      >
        <div className="flex items-center gap-3">
          {/* Date Badge */}
          {meetingDate && <DateBadge date={meetingDate} />}

          {/* Content */}
          <div className="flex-1 min-w-0 space-y-1">
            <div className="min-w-0">
              <h3 className="text-[12px] font-medium text-foreground truncate">
                {meeting.title ?? "Untitled Meeting"}
              </h3>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
                {(startTimeLabel || timeAgo) && (
                  <span className="flex items-center gap-1">
                    <HugeiconsIcon icon={Clock01Icon} className="w-3 h-3" />
                    {[startTimeLabel, timeAgo].filter(Boolean).join(" ")}
                  </span>
                )}
                {duration && (
                  <span className="flex items-center gap-1">
                    <HugeiconsIcon icon={Clock01Icon} className="w-3 h-3" />
                    {duration}
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <HugeiconsIcon icon={User02Icon} className="w-3 h-3" />
                  {pluralize(meeting.participantCount, "participant")}
                </span>
                <span>{pluralize(meeting.taskCount, "task")}</span>
                {sharedBadgeLabel && (
                  <Badge
                    variant="outline"
                    className="h-4 rounded-full border-accent/30 bg-accent/5 px-1.5 text-[9px] font-medium text-accent"
                  >
                    {sharedBadgeLabel}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          {/* Right side: Folder button */}
          <button
            ref={menuButtonRef}
            type="button"
            onClick={handleFolderClick}
            className={cn(
              "flex items-center gap-1.5 rounded shrink-0 text-[10px] transition-opacity",
              isInFolder
                ? "opacity-100 text-muted-foreground"
                : "text-accent opacity-0 group-hover:opacity-100 hover:text-accent/90"
            )}
            style={
              isInFolder && firstFolder
                ? { color: firstFolder.color }
                : undefined
            }
          >
            <HugeiconsIcon icon={Folder01Icon} size={14} className="shrink-0" />
            {isInFolder && firstFolder ? (
              <span className="truncate max-w-24">{firstFolder.name}</span>
            ) : (
              <span className="whitespace-nowrap">Add to folder</span>
            )}
          </button>
        </div>
      </button>

      {/* Folder Picker */}
      <FolderPicker
        folders={folders}
        selectedFolderIds={meetingFolderIds}
        onToggleFolder={handleToggleFolder}
        isOpen={showFolderPicker}
        onClose={() => setShowFolderPicker(false)}
        anchorRef={menuButtonRef}
      />
    </div>
  );
}

function formatMeetingTime(dateStr: string | null): string {
  if (!dateStr) return "";

  const date = new Date(dateStr);
  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function pluralize(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function getSharedBadgeLabel(meeting: MeetingListItem): string | null {
  if (meeting.viewerAccess.kind === "participant") return null;
  const sharer =
    meeting.viewerAccess.sharedBy?.name?.trim() ||
    meeting.viewerAccess.sharedBy?.email?.trim();
  return sharer ? `Shared by ${sharer}` : "Shared with you";
}
