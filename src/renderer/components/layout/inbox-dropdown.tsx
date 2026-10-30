import { t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  BeltIcon,
  CalendarClockIcon,
  CheckmarkCircle01Icon,
  File01Icon,
  NineCircleIcon,
  RoboticIcon,
  RotateClockwiseIcon,
  Video02Icon,
} from "@hugeicons/core-free-icons";
import { useEffect, useRef, type RefObject } from "react";
import { cn } from "@renderer/lib/utils";
import { EmptyState } from "@renderer/components/ui/empty-state";
import {
  useInboxNotifications,
  useMarkNotificationsRead,
  useMarkAllNotificationsRead,
  useInboxNewNotificationListener,
} from "@renderer/hooks";
import type { InboxNotification } from "@shared/types";
import { isScheduleNotification } from "@renderer/features/schedules/lib/schedule-deep-link";
import {
  isAgentMessage,
  isHighPriorityAgentMessage,
} from "@shared/agent-message";
import { AgentSenderLabel } from "@renderer/features/inbox/components/agent-sender-label";

interface InboxDropdownProps {
  isOpen: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLButtonElement>;
  onNotificationAction?: (notification: InboxNotification) => void;
}

export function InboxDropdown({
  isOpen,
  onClose,
  anchorRef,
  onNotificationAction,
}: InboxDropdownProps) {
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Fetch notifications
  const { data: notifications = [], isLoading } = useInboxNotifications();
  const markAsRead = useMarkNotificationsRead();
  const markAllAsRead = useMarkAllNotificationsRead();

  // Listen for new notifications
  useInboxNewNotificationListener();

  // Close on click outside
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        anchorRef.current &&
        !anchorRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen, onClose, anchorRef]);

  // Close on escape
  useEffect(() => {
    if (!isOpen) return;

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkAllRead = () => {
    markAllAsRead.mutate();
  };

  const handleNotificationClick = (notification: InboxNotification) => {
    // Mark as read when clicked
    if (!notification.read) {
      markAsRead.mutate([notification.id]);
    }

    onNotificationAction?.(notification);
    onClose();
  };

  return (
    <div
      ref={dropdownRef}
      className="absolute top-full end-0 mt-1 w-80 bg-card border border-border rounded-lg shadow-xl z-50 overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <h3 className="font-medium text-foreground">{t("Inbox")}</h3>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={handleMarkAllRead}
            disabled={markAllAsRead.isPending}
            className="text-xs text-[var(--tone-sand)] hover:text-[var(--tone-sand)] transition-colors disabled:opacity-50"
          >
            {t("Mark all as read")}
          </button>
        )}
      </div>

      {/* Notifications list */}
      <div className="max-h-[400px] overflow-y-auto">
        {isLoading ? (
          <LoadingState />
        ) : notifications.length === 0 ? (
          <EmptyState
            icon={BeltIcon}
            title={t("No notifications yet")}
            description={t(
              "You'll be notified when your meetings are processed"
            )}
          />
        ) : (
          <div className="divide-y divide-border">
            {notifications.map((notification) => (
              <NotificationItem
                key={notification.id}
                notification={notification}
                onClick={() => handleNotificationClick(notification)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Footer */}
      {notifications.length > 0 && (
        <div className="border-t border-border p-2">
          <button
            type="button"
            className="w-full py-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            {t("View all notifications")}
          </button>
        </div>
      )}
    </div>
  );
}

function LoadingState() {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4">
      <HugeiconsIcon
        icon={RotateClockwiseIcon}
        size={24}
        className="text-muted-foreground animate-spin"
      />
      <p className="text-sm text-muted-foreground mt-2">{t("Loading...")}</p>
    </div>
  );
}

function NotificationItem({
  notification,
  onClick,
}: {
  notification: InboxNotification;
  onClick: () => void;
}) {
  const fromAgent = isAgentMessage(notification);
  const highPriority = isHighPriorityAgentMessage(notification);

  const getIcon = () => {
    // An agent message may link to /schedules/…; it still gets the agent icon.
    if (!fromAgent && isScheduleNotification(notification)) {
      const kind =
        notification.metadata &&
        typeof notification.metadata === "object" &&
        typeof notification.metadata.kind === "string"
          ? notification.metadata.kind
          : null;
      return (
        <HugeiconsIcon
          icon={CalendarClockIcon}
          size={16}
          weight="fill"
          className={
            kind === "schedule_run_failed"
              ? "text-[var(--tone-rose)]"
              : "text-[var(--tone-sand)]"
          }
        />
      );
    }

    switch (notification.type) {
      case "TRANSCRIPT_READY":
        return (
          <HugeiconsIcon
            icon={File01Icon}
            size={16}
            weight="fill"
            className="text-[var(--tone-mint)]"
          />
        );
      case "MEETING_COMPLETED":
        return (
          <HugeiconsIcon
            icon={Video02Icon}
            size={16}
            weight="fill"
            className="text-[var(--tone-sky)]"
          />
        );
      case "TASK_CREATED":
      case "TASK_APPROVED":
      case "TASK_UPDATED":
        return (
          <HugeiconsIcon
            icon={CheckmarkCircle01Icon}
            size={16}
            weight="fill"
            className="text-[var(--tone-sand)]"
          />
        );
      case "SYNC_COMPLETED":
        return (
          <HugeiconsIcon
            icon={RotateClockwiseIcon}
            size={16}
            weight="fill"
            className="text-[var(--tone-mint)]"
          />
        );
      case "VERCEL_DEPLOY_FAILED":
      case "VERCEL_RUNTIME_ERROR_SPIKE":
        return (
          <HugeiconsIcon
            icon={NineCircleIcon}
            size={16}
            weight="fill"
            className="text-[var(--tone-peach)]"
          />
        );
      case "AGENT_MESSAGE":
        return (
          <HugeiconsIcon
            icon={RoboticIcon}
            size={16}
            weight="fill"
            className={
              highPriority
                ? "text-[var(--tone-peach)]"
                : "text-[var(--tone-lilac)]"
            }
          />
        );
      default:
        return (
          <HugeiconsIcon
            icon={NineCircleIcon}
            size={16}
            weight="fill"
            className="text-muted-foreground"
          />
        );
    }
  };

  const formatTime = (dateStr: string) => {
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
    return t("{count}d ago", { count: diffDays });
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full flex items-start gap-3 px-4 py-3 text-start hover:bg-muted/60 transition-colors",
        !notification.read && "bg-muted/40"
      )}
    >
      <div className="shrink-0 mt-0.5">{getIcon()}</div>
      <div className="flex-1 min-w-0">
        <p
          dir={fromAgent ? "auto" : undefined}
          className={cn(
            "text-sm",
            notification.read
              ? "text-muted-foreground"
              : "text-foreground font-medium"
          )}
        >
          {notification.title}
        </p>
        {notification.description && (
          <p
            dir={fromAgent ? "auto" : undefined}
            className={cn(
              "text-xs text-muted-foreground mt-0.5 line-clamp-2",
              fromAgent && "whitespace-pre-line break-words"
            )}
          >
            {notification.description}
          </p>
        )}
        <p className="text-caption text-muted-foreground mt-1">
          {fromAgent && (
            <>
              {highPriority && (
                <span className="font-medium text-[var(--tone-peach)]">
                  {t("High priority")} ·{" "}
                </span>
              )}
              <AgentSenderLabel notification={notification} />{" "}
              ·{" "}
            </>
          )}
          {formatTime(notification.createdAt)}
        </p>
      </div>
      {!notification.read && (
        <div className="w-2 h-2 rounded-full bg-[var(--tone-sand)] shrink-0 mt-1.5" />
      )}
    </button>
  );
}
