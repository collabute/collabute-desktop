import { useState, useCallback } from "react";
import {
  CheckCircleIcon,
  WarningCircleIcon,
  VideoCameraIcon,
  FileTextIcon,
  ListChecksIcon,
  ArrowsClockwiseIcon,
  TrashIcon,
  CheckIcon,
  TrayIcon,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { EmptyState } from "../ui/empty-state";
import { Tabs, type TabItem } from "../ui/tabs";
import {
  useInboxNotifications,
  useInboxUnreadCount,
  useMarkNotificationsRead,
  useMarkAllNotificationsRead,
  useDeleteNotification,
  useInboxNewNotificationListener,
} from "../../hooks";
import type {
  InboxNotification,
  InboxNotificationType,
} from "../../../shared/types";

/* ─────────────────────────────────────────────────────────
 * INBOX LAYOUT – aligned with app design language
 *
 * Spacing: px-6 (page), py-3 (header), py-6 (content)
 * Typography: text-title (page), text-[13px] (row title), text-[11px] (meta)
 * List: space-y-1, row px-3 py-2.5 (matches MeetingCardMinimal)
 * ───────────────────────────────────────────────────────── */

const LAYOUT = {
  pageX: "px-2",
  contentY: "py-6",
  rowPadding: "px-3 py-2.5",
  rowGap: "gap-3",
  iconSizeRow: 18,
  iconBoxSize: "w-8 h-8",
} as const;

type InboxFilter = "all" | "unread";

interface InboxViewProps {
  onNotificationAction?: (notification: InboxNotification) => void;
}

function getNotificationIcon(type: InboxNotificationType) {
  const size = LAYOUT.iconSizeRow;
  switch (type) {
    case "TRANSCRIPT_READY":
      return (
        <FileTextIcon size={size} weight="fill" className="text-emerald-500" />
      );
    case "MEETING_COMPLETED":
      return (
        <VideoCameraIcon size={size} weight="fill" className="text-sky-500" />
      );
    case "TASK_CREATED":
    case "TASK_APPROVED":
    case "TASK_UPDATED":
      return (
        <CheckCircleIcon size={size} weight="fill" className="text-amber-500" />
      );
    case "SUGGESTION_CREATED":
      return (
        <ListChecksIcon size={size} weight="fill" className="text-purple-500" />
      );
    case "SYNC_COMPLETED":
      return (
        <ArrowsClockwiseIcon
          size={size}
          weight="fill"
          className="text-teal-500"
        />
      );
    default:
      return (
        <WarningCircleIcon
          size={size}
          weight="fill"
          className="text-muted-foreground"
        />
      );
  }
}

function formatNotificationTime(dateStr: string): string {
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
  return date.toLocaleDateString();
}

function NotificationRow({
  notification,
  onClick,
  onMarkRead,
  onDelete,
}: {
  notification: InboxNotification;
  onClick: () => void;
  onMarkRead: () => void;
  onDelete: () => void;
}) {
  const [showActions, setShowActions] = useState(false);
  const markRead = useMarkNotificationsRead();
  const deleteNotification = useDeleteNotification();

  const handleMarkRead = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!notification.read) {
      markRead.mutate([notification.id]);
      onMarkRead();
    }
  };

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    deleteNotification.mutate(notification.id);
    onDelete();
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      onMouseEnter={() => setShowActions(true)}
      onMouseLeave={() => setShowActions(false)}
      className={cn(
        "group flex items-start rounded-lg transition-colors cursor-pointer",
        LAYOUT.rowGap,
        LAYOUT.rowPadding,
        "hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        !notification.read && "bg-muted/30"
      )}
    >
      <div
        className={cn(
          "shrink-0 mt-0.5 rounded-lg bg-muted/80 flex items-center justify-center",
          LAYOUT.iconBoxSize
        )}
      >
        {getNotificationIcon(notification.type)}
      </div>
      <div className="flex-1 min-w-0">
        <p
          className={cn(
            "text-[13px] leading-snug",
            notification.read
              ? "text-muted-foreground"
              : "text-foreground font-medium"
          )}
        >
          {notification.title}
        </p>
        {notification.description && (
          <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">
            {notification.description}
          </p>
        )}
        <p className="text-[11px] text-muted-foreground mt-1">
          {formatNotificationTime(notification.createdAt)}
        </p>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {!notification.read && (
          <button
            type="button"
            onClick={handleMarkRead}
            disabled={markRead.isPending}
            className={cn(
              "p-1.5 rounded-md transition-opacity",
              showActions ? "opacity-100" : "opacity-0 group-hover:opacity-100",
              "text-muted-foreground hover:text-foreground hover:bg-muted"
            )}
            title="Mark as read"
            aria-label="Mark as read"
          >
            <CheckIcon size={14} />
          </button>
        )}
        <button
          type="button"
          onClick={handleDelete}
          disabled={deleteNotification.isPending}
          className={cn(
            "p-1.5 rounded-md transition-opacity",
            showActions ? "opacity-100" : "opacity-0 group-hover:opacity-100",
            "text-muted-foreground hover:text-destructive hover:bg-destructive/10"
          )}
          title="Delete"
          aria-label="Delete notification"
        >
          <TrashIcon size={14} />
        </button>
      </div>
    </div>
  );
}

export function InboxView({ onNotificationAction }: InboxViewProps) {
  const [filter, setFilter] = useState<InboxFilter>("all");
  const { data: notifications = [], isLoading } = useInboxNotifications({
    unreadOnly: filter === "unread",
  });
  const { data: unreadCount = 0 } = useInboxUnreadCount();
  const markAllAsRead = useMarkAllNotificationsRead();

  useInboxNewNotificationListener();

  const handleNotificationClick = useCallback(
    (notification: InboxNotification) => {
      if (!notification.read) {
        // Mark as read is handled in NotificationRow
      }
      onNotificationAction?.(notification);
    },
    [onNotificationAction]
  );

  const handleMarkAllRead = () => {
    markAllAsRead.mutate();
  };

  const tabs: TabItem<InboxFilter>[] = [
    { id: "all", label: "All" },
    {
      id: "unread",
      label: "Unread",
      badge:
        unreadCount > 0 ? (unreadCount > 99 ? "99+" : unreadCount) : undefined,
    },
  ];

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Tabs + actions bar (title/icon in topbar) */}
      <div
        className={cn("shrink-0 border-b border-border", LAYOUT.pageX, "py-2")}
      >
        <div className="flex items-center justify-between">
          <Tabs
            tabs={tabs}
            activeTab={filter}
            onChange={setFilter}
            ariaLabel="Filter notifications"
          />
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={markAllAsRead.isPending}
              className="text-sm font-medium text-primary hover:text-primary/90 transition-colors disabled:opacity-50"
            >
              Mark all as read
            </button>
          )}
        </div>
      </div>

      {/* Notifications list */}
      <main
        className={cn("flex-1 overflow-y-auto", LAYOUT.pageX, LAYOUT.contentY)}
      >
        <div className="max-w-2xl mx-auto">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-16">
              <ArrowsClockwiseIcon
                size={32}
                weight="bold"
                className="text-muted-foreground animate-spin"
              />
              <p className="text-sm text-muted-foreground mt-3">
                Loading notifications...
              </p>
            </div>
          ) : notifications.length === 0 ? (
            <EmptyState
              icon={TrayIcon}
              title={
                filter === "unread"
                  ? "No unread notifications"
                  : "No notifications yet"
              }
              description={
                filter === "unread"
                  ? "You're all caught up"
                  : "You'll be notified when your meetings are processed and tasks are updated"
              }
            />
          ) : (
            <div className="space-y-1">
              {notifications.map((notification) => (
                <NotificationRow
                  key={notification.id}
                  notification={notification}
                  onClick={() => handleNotificationClick(notification)}
                  onMarkRead={() => {}}
                  onDelete={() => {}}
                />
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
