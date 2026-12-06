import { getIntlLocale, t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  ArrowRight01Icon,
  Cancel01Icon,
  Chat01Icon,
  CheckmarkCircle01Icon,
  Clock01Icon,
  Folder01Icon,
  LinerIcon,
  NineCircleIcon,
  User02Icon,
} from "@hugeicons/core-free-icons";
import { useRef, useState, type ReactNode } from "react";
import { cn } from "@renderer/lib/utils";
import { useRowContextMenu } from "@renderer/lib/ui/native-context-menu";
import { DateBadge } from "@renderer/components/ui/date-badge";
import { FolderPicker } from "@renderer/features/folders/components";
import { ParticipantAvatarStack } from "./participant-avatar-stack";
import { MeetingSharedByBadge } from "./meeting-shared-by-badge";
import {
  useFolders,
  useItemFolderIds,
  useToggleItemFolder,
} from "@renderer/features/folders/hooks/use-folder-queries";
import type { MeetingListItem } from "@shared/types";

interface MeetingCardMinimalProps {
  meeting: MeetingListItem;
  onClick: () => void;
  showActions?: boolean;
  onViewDetails?: () => void;
  onChatWithAI?: () => void;
  isChatWithAIDisabled?: boolean;
  showFolderControl?: boolean;
  onDismiss?: () => void;
  showStatus?: boolean;
  className?: string;
  metadataOverride?: ReactNode;
  footerActions?: ReactNode;
  footerBordered?: boolean;
  inlineActions?: ReactNode;
  titleAccessory?: ReactNode;
  dateBadgeVariant?: "default" | "upcoming";
  showParticipantAvatars?: boolean;
}

export function MeetingCardMinimal({
  meeting,
  onClick,
  showActions = false,
  onViewDetails,
  onChatWithAI,
  isChatWithAIDisabled = false,
  showFolderControl = true,
  onDismiss,
  showStatus = false,
  className,
  metadataOverride,
  footerActions,
  footerBordered = true,
  inlineActions,
  titleAccessory,
  dateBadgeVariant = "default",
  showParticipantAvatars = true,
}: MeetingCardMinimalProps) {
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const folderButtonRef = useRef<HTMLButtonElement>(null);
  const { menuOpen, onContextMenu } = useRowContextMenu();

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
  const startTimeLabel = formatMeetingTime(
    meeting.actualStart || meeting.scheduledStart
  );
  const participantPreview = meeting.participantsPreview ?? [];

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
  const shouldShowDefaultFooter =
    showActions && (onViewDetails || onChatWithAI);
  const shouldShowFooter = Boolean(footerActions) || shouldShowDefaultFooter;
  const shouldShowParticipantAvatars =
    showParticipantAvatars &&
    meeting.participantCount > 0 &&
    participantPreview.length > 0;

  return (
    <div
      onContextMenu={(event) =>
        onContextMenu(event, [
          { id: "open", label: t("Open"), run: onClick },
          onChatWithAI && {
            id: "chat",
            label: t("Chat About Meeting"),
            enabled: !isChatWithAIDisabled,
            run: onChatWithAI,
          },
          showFolderControl && {
            id: "folder",
            label: t("Add to Folder…"),
            run: () => setShowFolderPicker(true),
          },
          onDismiss && "separator",
          onDismiss && { id: "dismiss", label: t("Dismiss"), run: onDismiss },
        ])
      }
      className={cn(
        "relative group rounded-md card-glass-hover",
        menuOpen && "bg-muted/50",
        className
      )}
    >
      {onDismiss && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDismiss();
          }}
          className="absolute end-2 top-2 z-10 p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          aria-label={t("Dismiss")}
        >
          <HugeiconsIcon icon={Cancel01Icon} size={14} weight="bold" />
        </button>
      )}

      <div className="flex items-start gap-3 px-1 py-1">
        <button
          type="button"
          onClick={onClick}
          className={cn(
            "press-subtle flex flex-1 items-start gap-3 min-w-0 text-start rounded-lg p-0.5 transition-colors focus-visible:bg-muted/50",
            onDismiss && "pe-8"
          )}
        >
          {meetingDate && (
            <DateBadge date={meetingDate} variant={dateBadgeVariant} />
          )}

          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center gap-2 min-w-0">
              <h3
                dir="auto"
                className="flex-1 min-w-0 truncate text-start text-meta font-medium text-foreground"
              >
                {meeting.title ?? t("Untitled meeting")}
              </h3>
              {titleAccessory ? (
                <div className="shrink-0">{titleAccessory}</div>
              ) : null}
            </div>

            {showStatus && (
              <div className="flex items-center gap-2 text-caption text-muted-foreground">
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5",
                    meeting.status === "COMPLETED" && "text-[var(--tone-mint)]",
                    meeting.status === "TRANSCRIPT_READY" && "text-accent",
                    meeting.status === "PROCESSING" && "text-accent",
                    meeting.status === "FAILED" && "text-destructive"
                  )}
                >
                  {(meeting.status === "COMPLETED" ||
                    meeting.status === "TRANSCRIPT_READY") && (
                    <HugeiconsIcon
                      icon={CheckmarkCircle01Icon}
                      size={12}
                      weight="fill"
                    />
                  )}
                  {meeting.status === "PROCESSING" && (
                    <HugeiconsIcon
                      icon={LinerIcon}
                      size={12}
                      className="animate-spin"
                    />
                  )}
                  {meeting.status === "FAILED" && (
                    <HugeiconsIcon
                      icon={NineCircleIcon}
                      size={12}
                      weight="fill"
                    />
                  )}
                  {formatStatus(meeting.status)}
                </span>
                {timeAgo && <span>· {timeAgo}</span>}
              </div>
            )}

            {metadataOverride ? (
              <div className="mt-0.5 text-micro text-muted-foreground">
                {metadataOverride}
              </div>
            ) : (
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-micro text-muted-foreground">
                {(startTimeLabel || timeAgo) && !showStatus && (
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
                {meeting.mode === "MEETING_ROOM" && (
                  <span
                    className="inline-flex items-center rounded-md border border-border/60 bg-muted/50 px-1.5 py-0.5 text-micro font-medium text-muted-foreground"
                    title={t(
                      "Recorded in a room on one device. Voices are labeled Speaker 1, Speaker 2, and named when people introduce themselves."
                    )}
                  >
                    {t("Meeting Room")}
                  </span>
                )}
                <MeetingSharedByBadge meeting={meeting} />
              </div>
            )}
          </div>
        </button>

        {inlineActions && (
          <div className="shrink-0 self-center">{inlineActions}</div>
        )}

        {(shouldShowParticipantAvatars || showFolderControl) && (
          <div className="flex shrink-0 items-center justify-end gap-3 self-center">
            {showFolderControl && (
              <button
                ref={folderButtonRef}
                type="button"
                onClick={handleFolderClick}
                className={cn(
                  "flex items-center gap-1.5 rounded text-micro transition-opacity",
                  isInFolder
                    ? "opacity-100 text-muted-foreground"
                    : "text-accent opacity-0 group-hover:opacity-100 hover:text-accent/90",
                  showFolderPicker && "opacity-100"
                )}
                style={
                  isInFolder && firstFolder
                    ? { color: firstFolder.color }
                    : undefined
                }
              >
                <HugeiconsIcon
                  icon={Folder01Icon}
                  className="w-3.5 h-3.5 shrink-0"
                />
                {isInFolder && firstFolder ? (
                  <span className="truncate max-w-24">{firstFolder.name}</span>
                ) : (
                  <span className="whitespace-nowrap">
                    {t("Add to folder")}
                  </span>
                )}
              </button>
            )}

            {shouldShowParticipantAvatars && (
              <ParticipantAvatarStack
                participants={participantPreview}
                totalCount={meeting.participantCount}
                size="sm"
                maxVisible={5}
                tooltipPlacement="right"
              />
            )}
          </div>
        )}
      </div>

      {shouldShowFooter && (
        <div
          className={cn("flex", footerBordered && "border-t border-border/80")}
        >
          {footerActions ? (
            footerActions
          ) : (
            <>
              {onViewDetails && (
                <button
                  type="button"
                  onClick={onViewDetails}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-meta text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                >
                  <span>{t("View details")}</span>
                  <HugeiconsIcon
                    icon={ArrowRight01Icon}
                    size={12}
                    weight="bold"
                    className="rtl:-scale-x-100"
                  />
                </button>
              )}
              {onViewDetails && onChatWithAI && (
                <div className="w-px bg-border/80" />
              )}
              {onChatWithAI && (
                <button
                  type="button"
                  onClick={onChatWithAI}
                  disabled={isChatWithAIDisabled}
                  className={cn(
                    "flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-meta transition-colors",
                    isChatWithAIDisabled
                      ? "text-muted-foreground/60 cursor-not-allowed"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                  )}
                >
                  <HugeiconsIcon icon={Chat01Icon} size={12} weight="fill" />
                  <span>{t("Chat with AI")}</span>
                </button>
              )}
            </>
          )}
        </div>
      )}

      {showFolderControl && (
        <FolderPicker
          folders={folders}
          selectedFolderIds={meetingFolderIds}
          onToggleFolder={handleToggleFolder}
          isOpen={showFolderPicker}
          onClose={() => setShowFolderPicker(false)}
          anchorRef={folderButtonRef}
        />
      )}
    </div>
  );
}

function formatStatus(status: MeetingListItem["status"]): string {
  if (status === "COMPLETED") return t("Completed");
  if (status === "TRANSCRIPT_READY") return t("Transcript ready");
  if (status === "PROCESSING") return t("Processing");
  if (status === "FAILED") return t("Failed");
  if (status === "IN_PROGRESS") return t("In progress");
  return t("Scheduled");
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

  if (diffMins < 60) return t("{minutes}m", { minutes: diffMins });
  const hours = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  return mins > 0
    ? t("{hours}h {minutes}m", { hours, minutes: mins })
    : t("{hours}h", { hours });
}

function formatMeetingTime(dateStr: string | null): string {
  if (!dateStr) return "";

  const date = new Date(dateStr);
  return date.toLocaleTimeString(getIntlLocale(), {
    hour: "numeric",
    minute: "2-digit",
  });
}
