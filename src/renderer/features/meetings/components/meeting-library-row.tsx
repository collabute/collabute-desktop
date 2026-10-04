import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Delete02Icon,
  EllipsisIcon,
  Folder01Icon,
  TaskDaily02Icon,
  Video02Icon,
} from "@hugeicons/core-free-icons";
import { useRef, useState } from "react";
import { DateBadge } from "@renderer/components/ui/date-badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@renderer/components/ui/popover";
import { cn } from "@renderer/lib/utils";
import { FolderPicker } from "@renderer/features/folders/components";
import {
  useFolders,
  useItemFolderIds,
  useToggleItemFolder,
} from "@renderer/features/folders/hooks/use-folder-queries";
import type { MeetingListItem } from "@shared/types";
import { MeetingSharedByBadge } from "./meeting-shared-by-badge";
import { ParticipantAvatarStack } from "./participant-avatar-stack";

export const MEETING_LIBRARY_GRID_CLASS =
  "grid grid-cols-[40px_minmax(0,1fr)_112px_32px] items-center gap-x-8 gap-y-1 @[720px]/page:grid-cols-[40px_minmax(0,1fr)_128px_88px_minmax(120px,160px)_32px] @[980px]/page:grid-cols-[40px_minmax(180px,1.4fr)_140px_120px_88px_minmax(132px,168px)_32px]";

interface MeetingLibraryRowProps {
  meeting: MeetingListItem;
  isTaskCountKnown?: boolean;
  onClick: () => void;
  onDelete?: () => void;
}

export function MeetingLibraryGridHeader() {
  return (
    <div
      aria-hidden="true"
      className={cn(
        MEETING_LIBRARY_GRID_CLASS,
        "mb-2 px-2 text-[12px] font-medium uppercase tracking-wide text-muted-foreground"
      )}
    >
      <span />
      <span>Meeting</span>
      <span>People</span>
      <span className="hidden @[980px]/page:block">Source</span>
      <span className="hidden @[720px]/page:block">Tasks</span>
      <span className="hidden @[720px]/page:block">Shared</span>
      <span />
    </div>
  );
}

export function MeetingLibraryRow({
  meeting,
  isTaskCountKnown = true,
  onClick,
  onDelete,
}: MeetingLibraryRowProps) {
  const [actionsOpen, setActionsOpen] = useState(false);
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const actionButtonRef = useRef<HTMLButtonElement>(null);

  const { data: folders = [] } = useFolders();
  const { data: meetingFolderIds = [] } = useItemFolderIds(
    "meeting",
    meeting.id
  );
  const toggleFolder = useToggleItemFolder();

  const meetingDate =
    meeting.actualStart || meeting.scheduledStart || meeting.createdAt;
  const startTimeLabel = formatMeetingTime(
    meeting.actualStart || meeting.scheduledStart
  );
  const duration = formatDuration(meeting.actualStart, meeting.actualEnd);
  const participantPreview = meeting.participantsPreview ?? [];
  const sourceLabel = formatMeetingSource(meeting.source);
  const firstFolder = folders.find((folder) =>
    meetingFolderIds.includes(folder.id)
  );
  const canDelete = Boolean(onDelete && meeting.viewerAccess.canDelete);

  const handleToggleFolder = (folderId: string, isSelected: boolean) => {
    toggleFolder.mutate({
      folderId,
      itemType: "meeting",
      itemId: meeting.id,
      isSelected,
    });
  };

  const openFolderPicker = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setActionsOpen(false);
    setShowFolderPicker(true);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Open ${meeting.title?.trim() || "Untitled Meeting"}`}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.currentTarget !== event.target) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onClick();
        }
      }}
      className={cn(
        MEETING_LIBRARY_GRID_CLASS,
        "group rounded-lg p-2 text-left card-glass-hover cursor-pointer outline-none focus-visible:bg-muted/50 focus-visible:ring-1 focus-visible:ring-ring/50"
      )}
    >
      <DateBadge date={meetingDate} className="rounded-[4px]" />

      <div className="min-w-0">
        <h3 className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-foreground">
          <span className="truncate">{meeting.title ?? "Untitled Meeting"}</span>
          {meeting.prep ? (
            <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Prep
            </span>
          ) : null}
        </h3>
        <div className="mt-0.5 flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap text-[12px] text-muted-foreground">
          {startTimeLabel ? <span>{startTimeLabel}</span> : null}
          {duration ? (
            <span className="shrink-0">
              {startTimeLabel ? `· ${duration}` : duration}
            </span>
          ) : null}
          <span className="truncate @[980px]/page:hidden">
            {(startTimeLabel || duration) && "· "}
            {sourceLabel}
          </span>
          <span className="shrink-0 @[720px]/page:hidden">
            · {formatCompactMeta(meeting, isTaskCountKnown)}
          </span>
        </div>
      </div>

      <div className="flex min-w-0 items-center gap-2">
        {meeting.participantCount > 0 && participantPreview.length > 0 ? (
          <ParticipantAvatarStack
            participants={participantPreview}
            totalCount={meeting.participantCount}
            size="sm"
            maxVisible={3}
            variant="library"
          />
        ) : null}
        <span
          className={cn(
            "truncate text-[12px] text-muted-foreground",
            meeting.participantCount === 0 && "italic text-muted-foreground"
          )}
        >
          {meeting.participantCount === 0
            ? "None"
            : `${meeting.participantCount} ${meeting.participantCount === 1 ? "person" : "people"}`}
        </span>
      </div>

      <div className="hidden min-w-0 items-center gap-2 text-[12px] text-muted-foreground @[980px]/page:flex">
        <MeetingSourceIcon source={meeting.source} />
        <span className="truncate">{sourceLabel}</span>
      </div>

      <div className="hidden min-w-0 items-center @[720px]/page:flex">
        <TaskOutcome
          taskCount={meeting.taskCount}
          isTaskCountKnown={isTaskCountKnown}
        />
      </div>

      <div className="hidden min-w-0 items-center @[720px]/page:flex">
        <MeetingSharedByBadge meeting={meeting} className="max-w-full" />
      </div>

      <div className="flex justify-end">
        <Popover open={actionsOpen} onOpenChange={setActionsOpen}>
          <PopoverTrigger asChild>
            <button
              ref={actionButtonRef}
              type="button"
              aria-label={`Actions for ${meeting.title?.trim() || "Untitled Meeting"}`}
              onClick={(event) => event.stopPropagation()}
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-all hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/50 group-hover:opacity-100 group-focus-within:opacity-100",
                (actionsOpen || showFolderPicker) && "opacity-100"
              )}
            >
              <HugeiconsIcon icon={EllipsisIcon} className="h-3.5 w-3.5" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            side="bottom"
            sideOffset={6}
            collisionPadding={12}
            onClick={(event) => event.stopPropagation()}
            className="!w-48 !rounded-lg !p-1.5"
          >
            <button
              type="button"
              onClick={openFolderPicker}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-muted"
            >
              <HugeiconsIcon
                icon={Folder01Icon}
                className="h-3.5 w-3.5 shrink-0"
                style={firstFolder ? { color: firstFolder.color } : undefined}
              />
              <span className="truncate">
                {firstFolder ? firstFolder.name : "Add to folder"}
              </span>
            </button>
            {canDelete ? (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setActionsOpen(false);
                  onDelete?.();
                }}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-destructive transition-colors hover:bg-destructive/10"
              >
                <HugeiconsIcon
                  icon={Delete02Icon}
                  className="h-3.5 w-3.5 shrink-0"
                />
                Delete meeting
              </button>
            ) : null}
          </PopoverContent>
        </Popover>
      </div>

      {showFolderPicker ? (
        <div
          className="contents"
          onClick={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <FolderPicker
            folders={folders}
            selectedFolderIds={meetingFolderIds}
            onToggleFolder={handleToggleFolder}
            isOpen
            onClose={() => setShowFolderPicker(false)}
            anchorRef={actionButtonRef}
          />
        </div>
      ) : null}
    </div>
  );
}

function TaskOutcome({
  taskCount,
  isTaskCountKnown,
}: {
  taskCount: number;
  isTaskCountKnown: boolean;
}) {
  if (!isTaskCountKnown) {
    return <span className="text-[12px] text-muted-foreground">— tasks</span>;
  }

  if (taskCount === 0) {
    return <span className="text-[12px] text-muted-foreground">0 tasks</span>;
  }

  return (
    <span className="inline-flex items-center gap-1 text-[12px] font-medium text-foreground">
      <HugeiconsIcon icon={TaskDaily02Icon} className="h-3 w-3 shrink-0" />
      {pluralize(taskCount, "task")}
    </span>
  );
}

function formatCompactMeta(
  meeting: MeetingListItem,
  isTaskCountKnown: boolean
): string {
  const parts: string[] = [];
  if (meeting.viewerAccess.kind !== "participant") parts.push("Shared");
  if (!isTaskCountKnown) {
    parts.push("— tasks");
  } else {
    parts.push(pluralize(meeting.taskCount, "task"));
  }
  return parts.join(" · ");
}

function formatMeetingSource(source: MeetingListItem["source"]): string {
  if (source === "GOOGLE_MEET") return "Google Meet";
  if (source === "ZOOM") return "Zoom";
  return "Conference Room";
}

function MeetingSourceIcon({ source }: { source: MeetingListItem["source"] }) {
  if (source === "GOOGLE_MEET" || source === "ZOOM") {
    return (
      <img
        src={
          source === "GOOGLE_MEET"
            ? "/google-meet-logo.svg"
            : "/zoom-meeting-logo.svg"
        }
        alt=""
        aria-hidden="true"
        draggable={false}
        className="h-3.5 w-3.5 shrink-0 object-contain"
      />
    );
  }

  return (
    <HugeiconsIcon
      icon={Video02Icon}
      className="h-3.5 w-3.5 shrink-0 opacity-60"
    />
  );
}

function formatDuration(
  startStr: string | null,
  endStr: string | null
): string {
  if (!startStr || !endStr) return "";

  const start = new Date(startStr);
  const end = new Date(endStr);
  const diffMins = Math.floor((end.getTime() - start.getTime()) / 60000);

  if (diffMins < 60) return `${diffMins}m`;
  const hours = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

function formatMeetingTime(dateStr: string | null): string {
  if (!dateStr) return "";

  return new Date(dateStr).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function pluralize(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}
