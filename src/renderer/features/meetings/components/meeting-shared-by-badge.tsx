import { t } from "@renderer/lib/i18n";
import type { MeetingListItem, MeetingUserSummary } from "@shared/types";
import { cn } from "@renderer/lib/utils";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@renderer/components/ui/avatar";
import { Badge } from "@renderer/components/ui/badge";

interface MeetingSharedByBadgeProps {
  meeting: MeetingListItem;
  className?: string;
}

export function MeetingSharedByBadge({
  meeting,
  className,
}: MeetingSharedByBadgeProps) {
  if (meeting.viewerAccess.kind === "participant") return null;

  const sharedBy = meeting.viewerAccess.sharedBy;
  const sharedByLabel = getMeetingUserLabel(sharedBy);
  const badgeLabel = sharedByLabel
    ? `Shared by ${sharedByLabel}`
    : t("Shared with you");

  return (
    <Badge
      variant="outline"
      className={cn(
        "h-5 rounded-full border-accent/30 bg-accent/5 ps-0.5 pe-1.5 text-[9px] font-medium text-accent",
        className
      )}
      title={badgeLabel}
    >
      {sharedBy && (
        <Avatar
          size="xs"
          aria-hidden="true"
          className="size-4 shrink-0 ring-1 ring-accent/15"
        >
          {sharedBy.image ? <AvatarImage src={sharedBy.image} alt="" /> : null}
          <AvatarFallback className="bg-accent/10 text-[8px] text-accent">
            {getInitials(sharedByLabel ?? "Shared")}
          </AvatarFallback>
        </Avatar>
      )}
      <span className="max-w-[16rem] truncate">{badgeLabel}</span>
    </Badge>
  );
}

function getMeetingUserLabel(user: MeetingUserSummary | null): string | null {
  if (!user) return null;
  return user.name?.trim() || user.email?.trim() || null;
}

function getInitials(name: string): string {
  const parts = name
    .split(" ")
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}
