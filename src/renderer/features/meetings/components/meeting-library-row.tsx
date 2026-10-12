import { getIntlLocale, t } from "@renderer/lib/i18n";
import { HugeiconsIcon, SpinnerGapIcon } from "@renderer/lib/hugeicons";
import {
  Delete02Icon,
  EllipsisIcon,
  Folder01Icon,
  Video02Icon,
} from "@hugeicons/core-free-icons";
import { useRef, useState } from "react";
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
import { ParticipantAvatarStack } from "./participant-avatar-stack";

export const MEETING_LIBRARY_GRID_CLASS =
  "grid grid-cols-[48px_minmax(0,1fr)_28px] items-center gap-x-5 @[720px]/page:grid-cols-[48px_minmax(0,1fr)_148px_132px_28px] @[980px]/page:grid-cols-[48px_minmax(200px,1fr)_140px_148px_56px_124px_28px]";

interface MeetingLibraryRowProps {
  meeting: MeetingListItem;
  isTaskCountKnown?: boolean;
  /** Softly highlight the row (the next upcoming meeting). */
  highlighted?: boolean;
  /** False for later rows on the same day, so the date reads once per day. */
  showDate?: boolean;
  nowMs?: number;
  onClick: () => void;
  onDelete?: () => void;
}

export function MeetingLibraryGridHeader() {
  return (
    <div
      aria-hidden="true"
      className={cn(
        MEETING_LIBRARY_GRID_CLASS,
        "text-eyebrow border-b border-border px-3 pb-2.5 text-micro"
      )}
    >
      <span />
      <span>{t("Meeting")}</span>
      <span className="hidden @[720px]/page:block">{t("People")}</span>
      <span className="hidden @[980px]/page:block">{t("Source")}</span>
      <span className="hidden @[980px]/page:block">{t("Length")}</span>
      <span className="hidden @[720px]/page:block">{t("Outcome")}</span>
      <span />
    </div>
  );
}

export function MeetingLibraryRow({
  meeting,
  isTaskCountKnown = true,
  highlighted = false,
  showDate = true,
  nowMs,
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
      aria-label={t("Open {title}", {
        title: meeting.title?.trim() || t("Untitled meeting"),
      })}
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
        "group relative cursor-pointer border-b border-border px-3 py-3 text-start outline-none transition-colors duration-[var(--motion-fast)] last:border-b-0 hover:bg-foreground/[0.025] focus-visible:bg-foreground/[0.04] focus-visible:ring-1 focus-visible:ring-ring/50",
        highlighted &&
          "rounded-[14px] border-b-transparent bg-[linear-gradient(90deg,color-mix(in_srgb,var(--accent)_11%,transparent),transparent_70%)] hover:bg-[linear-gradient(90deg,color-mix(in_srgb,var(--accent)_15%,transparent),transparent_70%)] rtl:bg-[linear-gradient(270deg,color-mix(in_srgb,var(--accent)_11%,transparent),transparent_70%)] rtl:hover:bg-[linear-gradient(270deg,color-mix(in_srgb,var(--accent)_15%,transparent),transparent_70%)]"
      )}
    >
      {showDate ? <MeetingDateMark date={meetingDate} /> : <span />}

      <div className="min-w-0">
        <h3
          dir="auto"
          className="truncate text-start text-[14px] font-medium leading-5 tracking-[-0.005em] text-foreground"
        >
          {meeting.title?.trim() || t("Untitled meeting")}
        </h3>
        <MeetingStatusLine
          meeting={meeting}
          nowMs={nowMs}
          isTaskCountKnown={isTaskCountKnown}
          sourceLabel={sourceLabel}
        />
      </div>

      <div className="hidden min-w-0 items-center gap-2 @[720px]/page:flex">
        {meeting.participantCount > 0 && participantPreview.length > 0 ? (
          <ParticipantAvatarStack
            participants={participantPreview}
            totalCount={meeting.participantCount}
            size="sm"
            maxVisible={3}
            variant="library"
          />
        ) : null}
        <span className="truncate text-[12.5px] text-muted-foreground">
          {meeting.participantCount === 0
            ? t("Just you")
            : participantPreview.length > 0
              ? null
              : meeting.participantCount === 1
                ? t("1 person")
                : t("{count} people", { count: meeting.participantCount })}
        </span>
      </div>

      <div className="hidden min-w-0 items-center gap-2 text-[12.5px] text-muted-foreground @[980px]/page:flex">
        <MeetingSourceIcon source={meeting.source} />
        <span className="truncate">{sourceLabel}</span>
      </div>

      <div className="hidden font-mono text-xs tabular-nums text-muted-foreground @[980px]/page:block">
        {duration || "—"}
      </div>

      <div className="hidden min-w-0 items-center @[720px]/page:flex">
        <TaskOutcome
          status={meeting.status}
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
              aria-label={t("Actions for {title}", {
                title: meeting.title?.trim() || t("Untitled meeting"),
              })}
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
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start text-xs text-foreground transition-colors hover:bg-muted"
            >
              <HugeiconsIcon
                icon={Folder01Icon}
                className="h-3.5 w-3.5 shrink-0"
                style={firstFolder ? { color: firstFolder.color } : undefined}
              />
              <span className="truncate">
                {firstFolder ? firstFolder.name : t("Add to folder")}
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
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start text-xs text-destructive transition-colors hover:bg-destructive/10"
              >
                <HugeiconsIcon
                  icon={Delete02Icon}
                  className="h-3.5 w-3.5 shrink-0"
                />
                {t("Delete meeting")}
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

const WEEKDAY = new Intl.DateTimeFormat(getIntlLocale(), { weekday: "short" });
const DAY_OF_MONTH = new Intl.DateTimeFormat(getIntlLocale(), {
  day: "numeric",
});

/** Weekday over a serif day number — the calendar page, not a badge. */
function MeetingDateMark({ date }: { date: string }) {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return <span />;
  return (
    <span className="flex flex-col leading-none" aria-hidden="true">
      <span className="font-mono text-micro uppercase tracking-[0.06em] text-muted-foreground">
        {WEEKDAY.format(parsed)}
      </span>
      <span className="font-display mt-1 text-[22px] leading-none tracking-[-0.02em] text-foreground">
        {DAY_OF_MONTH.format(parsed)}
      </span>
    </span>
  );
}

function MeetingStatusLine({
  meeting,
  nowMs,
  isTaskCountKnown,
  sourceLabel,
}: {
  meeting: MeetingListItem;
  nowMs?: number;
  isTaskCountKnown: boolean;
  sourceLabel: string;
}) {
  const time = formatMeetingTime(meeting.actualStart || meeting.scheduledStart);
  const parts: React.ReactNode[] = [];

  if (meeting.status === "IN_PROGRESS") {
    parts.push(
      <span key="live" className="flex items-center gap-1.5 text-foreground">
        <span
          className="size-1.5 rounded-full bg-recording"
          aria-hidden="true"
        />
        {t("Live now")}
      </span>
    );
  } else if (meeting.status === "PROCESSING") {
    parts.push(
      <span key="processing" className="flex items-center gap-1.5">
        <SpinnerGapIcon
          className="size-3 animate-spin"
          strokeWidth={1.8}
          aria-hidden="true"
        />
        {t("Writing up the notes")}
      </span>
    );
  } else if (meeting.status === "FAILED") {
    parts.push(
      <span key="failed" className="text-destructive">
        {t("Couldn't process")}
      </span>
    );
  } else if (time) {
    parts.push(<span key="time">{time}</span>);
  }

  if (meeting.status === "SCHEDULED") {
    const startsIn = formatStartsIn(meeting.scheduledStart, nowMs);
    if (startsIn) parts.push(<span key="in">{startsIn}</span>);
  }

  if (meeting.prep) {
    parts.push(
      <span key="prep" className="text-lavender">
        {t("Prep is ready")}
      </span>
    );
  }

  if (meeting.viewerAccess.kind !== "participant") {
    const sharer =
      meeting.viewerAccess.sharedBy?.name?.trim() ||
      meeting.viewerAccess.sharedBy?.email?.trim();
    parts.push(
      <span key="shared" className="truncate text-lavender">
        {sharer
          ? t("Shared by {name}", { name: sharer })
          : t("Shared with you")}
      </span>
    );
  }

  // Narrow rows have no columns, so carry the essentials here.
  const compact = [
    sourceLabel,
    isTaskCountKnown && meeting.taskCount > 0
      ? t("{count} to review", { count: meeting.taskCount })
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="mt-0.5 flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-meta leading-[18px] text-muted-foreground">
      {parts.map((part, index) => (
        <span key={index} className="flex min-w-0 items-center gap-1.5">
          {index > 0 ? (
            <span aria-hidden="true" className="text-muted-foreground/50">
              ·
            </span>
          ) : null}
          {part}
        </span>
      ))}
      <span className="flex shrink-0 items-center gap-1.5 @[720px]/page:hidden">
        {parts.length > 0 ? (
          <span aria-hidden="true" className="text-muted-foreground/50">
            ·
          </span>
        ) : null}
        {compact}
      </span>
    </div>
  );
}

function TaskOutcome({
  status,
  taskCount,
  isTaskCountKnown,
}: {
  status: MeetingListItem["status"];
  taskCount: number;
  isTaskCountKnown: boolean;
}) {
  if (
    status === "SCHEDULED" ||
    status === "IN_PROGRESS" ||
    status === "PROCESSING" ||
    status === "FAILED"
  ) {
    return <span className="text-[12.5px] text-muted-foreground/70">—</span>;
  }

  if (!isTaskCountKnown) {
    return <span className="text-[12.5px] text-muted-foreground/70">—</span>;
  }

  if (taskCount === 0) {
    return (
      <span className="text-[12.5px] text-muted-foreground">
        {t("All clear")}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2 text-[12.5px] font-medium text-foreground">
      <span className="size-1.5 rounded-full bg-lavender" aria-hidden="true" />
      {t("{count} to review", { count: taskCount })}
    </span>
  );
}

function formatStartsIn(start: string | null, nowMs?: number): string | null {
  if (!start || nowMs === undefined) return null;
  const minutes = Math.round((Date.parse(start) - nowMs) / 60000);
  if (!Number.isFinite(minutes) || minutes < 1) return null;
  if (minutes < 60) return t("in {minutes}m", { minutes });
  if (minutes < 24 * 60) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest
      ? t("in {hours}h {minutes}m", { hours, minutes: rest })
      : t("in {hours}h", { hours });
  }
  return null;
}

function formatMeetingSource(source: MeetingListItem["source"]): string {
  if (source === "GOOGLE_MEET") return "Google Meet";
  if (source === "ZOOM") return "Zoom";
  return t("Conference Room");
}

function MeetingSourceIcon({ source }: { source: MeetingListItem["source"] }) {
  if (source === "GOOGLE_MEET" || source === "ZOOM") {
    return (
      <span className="flex size-6 shrink-0 items-center justify-center rounded-[7px] bg-[#f6f3f8] ring-1 ring-black/5">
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
      </span>
    );
  }

  return (
    <span className="flex size-6 shrink-0 items-center justify-center rounded-[7px] border border-border bg-muted/70">
      <HugeiconsIcon
        icon={Video02Icon}
        className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
      />
    </span>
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

  if (diffMins < 60) return t("{minutes}m", { minutes: diffMins });
  const hours = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  return mins > 0
    ? t("{hours}h {minutes}m", { hours, minutes: mins })
    : t("{hours}h", { hours });
}

function formatMeetingTime(dateStr: string | null): string {
  if (!dateStr) return "";

  return new Date(dateStr).toLocaleTimeString(getIntlLocale(), {
    hour: "numeric",
    minute: "2-digit",
  });
}
