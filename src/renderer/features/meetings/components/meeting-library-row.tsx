import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  CheckmarkCircle01Icon,
  Delete02Icon,
  EllipsisIcon,
  Folder01Icon,
  LinerIcon,
  NineCircleIcon,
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
  "grid grid-cols-[40px_minmax(0,1fr)_96px_32px] items-center gap-3 @[600px]/page:grid-cols-[40px_minmax(0,1fr)_112px_112px_32px] @[800px]/page:grid-cols-[40px_minmax(140px,1fr)_112px_96px_72px_112px_32px]";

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
      <span className="hidden @[800px]/page:block">Source</span>
      <span className="hidden @[800px]/page:block">Duration</span>
      <span className="hidden @[600px]/page:block">Outcomes</span>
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
  const relativeTimeLabel = meeting.actualEnd
    ? formatRelativeTime(meeting.actualEnd)
    : meeting.createdAt
      ? formatRelativeTime(meeting.createdAt)
      : "";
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
        <h3 className="truncate text-[13px] font-medium text-foreground">
          {meeting.title ?? "Untitled Meeting"}
        </h3>
        <div className="mt-0.5 flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap text-[12px] text-muted-foreground">
          {startTimeLabel ? <span>{startTimeLabel}</span> : null}
          {relativeTimeLabel ? <span>· {relativeTimeLabel}</span> : null}
          <span className="hidden @[800px]/page:inline"> </span>
          <span className="truncate @[800px]/page:hidden">· {sourceLabel}</span>
          {duration ? (
            <span className="shrink-0 @[800px]/page:hidden">· {duration}</span>
          ) : null}
          <span className="shrink-0 @[600px]/page:hidden">
            · {formatCompactOutcome(meeting)}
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

      <div className="hidden min-w-0 items-center gap-2 text-[12px] text-muted-foreground @[800px]/page:flex">
        <MeetingSourceIcon source={meeting.source} />
        <span className="truncate">{sourceLabel}</span>
      </div>

      <span className="hidden text-[12px] text-muted-foreground @[800px]/page:block">
        {duration || "—"}
      </span>

      <div className="hidden min-w-0 flex-wrap items-center gap-x-2 gap-y-1 @[600px]/page:flex">
        <MeetingOutcome meeting={meeting} />
        <TaskOutcome
          taskCount={meeting.taskCount}
          isTaskCountKnown={isTaskCountKnown}
        />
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

function MeetingOutcome({ meeting }: { meeting: MeetingListItem }) {
  if (meeting.mode === "MEETING_ROOM") {
    return (
      <span className="inline-flex max-w-full items-center truncate rounded border border-border/60 bg-muted/30 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
        Meeting Room
      </span>
    );
  }

  if (meeting.viewerAccess.kind !== "participant") {
    return <MeetingSharedByBadge meeting={meeting} className="max-w-full" />;
  }

  const status = getStatusPresentation(meeting);

  return (
    <span
      className={cn(
        "inline-flex min-w-0 items-center gap-1 text-[12px] font-medium",
        status.className
      )}
    >
      <HugeiconsIcon
        icon={status.icon}
        className={cn("h-3 w-3 shrink-0", status.spin && "animate-spin")}
      />
      <span className="truncate">{status.label}</span>
    </span>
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

function getStatusPresentation(meeting: MeetingListItem): {
  label: string;
  className: string;
  icon: typeof CheckmarkCircle01Icon;
  spin?: boolean;
} {
  if (meeting.status === "PROCESSING") {
    return {
      label: "Processing",
      className: "text-muted-foreground",
      icon: LinerIcon,
      spin: true,
    };
  }
  if (meeting.status === "FAILED") {
    return {
      label: "Failed",
      className: "text-destructive",
      icon: NineCircleIcon,
    };
  }
  if (meeting.status === "IN_PROGRESS") {
    return {
      label: "In progress",
      className: "text-accent",
      icon: LinerIcon,
      spin: true,
    };
  }
  if (meeting.status === "SCHEDULED") {
    return {
      label: "Scheduled",
      className: "text-muted-foreground",
      icon: CheckmarkCircle01Icon,
    };
  }
  if (meeting.status === "TRANSCRIPT_READY" || meeting.hasTranscription) {
    return {
      label: "Ready",
      className: "text-foreground",
      icon: CheckmarkCircle01Icon,
    };
  }
  return {
    label: "Completed",
    className: "text-muted-foreground",
    icon: CheckmarkCircle01Icon,
  };
}

function formatCompactOutcome(meeting: MeetingListItem): string {
  if (meeting.mode === "MEETING_ROOM") return "Meeting Room";
  if (meeting.viewerAccess.kind !== "participant") return "Shared";
  return getStatusPresentation(meeting).label;
}

function formatMeetingSource(source: MeetingListItem["source"]): string {
  if (source === "GOOGLE_MEET") return "Google Meet";
  if (source === "ZOOM") return "Zoom";
  return "Manual";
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
