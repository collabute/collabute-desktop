import { getIntlLocale, t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Clock01Icon,
  Folder01Icon,
  User02Icon,
} from "@hugeicons/core-free-icons";
import { useState, useRef } from "react";
import { cn } from "@renderer/lib/utils";
import { DateBadge } from "@renderer/components/ui/date-badge";
import { FolderPicker } from "@renderer/features/folders/components";
import {
  useFolders,
  useItemFolderIds,
  useToggleItemFolder,
} from "@renderer/features/folders/hooks/use-folder-queries";
import type { MeetingListItem } from "@shared/types";
import { MeetingSharedByBadge } from "./meeting-shared-by-badge";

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

  return (
    <div className="relative group">
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "w-full text-start rounded-lg bg-transparent px-3 py-2.5",
          "card-glass-hover",
          "focus:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        )}
      >
        <div className="flex items-center gap-3">
          {/* Date Badge */}
          {meetingDate && <DateBadge date={meetingDate} />}

          {/* Content */}
          <div className="flex-1 min-w-0 space-y-1">
            <div className="min-w-0">
              <h3
                dir="auto"
                className="text-meta font-medium text-foreground truncate"
              >
                {meeting.title ?? t("Untitled meeting")}
              </h3>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-micro text-muted-foreground">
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
                  {meeting.participantCount === 1
                    ? t("1 participant")
                    : t("{count} participants", {
                        count: meeting.participantCount,
                      })}
                </span>
                <span>
                  {meeting.taskCount === 1
                    ? t("1 task")
                    : t("{count} tasks", { count: meeting.taskCount })}
                </span>
                <MeetingSharedByBadge meeting={meeting} />
              </div>
            </div>
          </div>

          {/* Right side: Folder button */}
          <button
            ref={menuButtonRef}
            type="button"
            onClick={handleFolderClick}
            className={cn(
              "flex items-center gap-1.5 rounded shrink-0 text-micro transition-opacity me-2",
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
              <span className="whitespace-nowrap">{t("Add to folder")}</span>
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
  return date.toLocaleTimeString(getIntlLocale(), {
    hour: "numeric",
    minute: "2-digit",
  });
}
