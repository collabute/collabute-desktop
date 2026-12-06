import { getIntlLocale, t } from "@renderer/lib/i18n";
import { LoadingState } from "@renderer/components/ui/loading-state";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  CalendarClockIcon,
  Delete02Icon,
  CheckmarkCircle01Icon,
  File01Icon,
  NineCircleIcon,
  RoboticIcon,
  RotateClockwiseIcon,
  TramIcon,
  Video02Icon,
} from "@hugeicons/core-free-icons";
import { useState, useCallback, useMemo } from "react";
import { cn } from "@renderer/lib/utils";
import { useRowContextMenu } from "@renderer/lib/ui/native-context-menu";
import { EmptyState } from "@renderer/components/ui/empty-state";
import { PageScrollLayout } from "@renderer/components/layout/page-container";
import { InlineNotice } from "@renderer/components/ui/inline-notice";
import { Tabs, type TabItem } from "@renderer/components/ui/tabs";
import {
  useInboxNotifications,
  useInboxUnreadCount,
  useMarkNotificationsRead,
  useMarkAllNotificationsRead,
  useDeleteNotification,
  useInboxNewNotificationListener,
} from "@renderer/hooks";
import {
  getNotificationAnalyticsProperties,
  mapInboxNotificationToEvent,
} from "@renderer/lib/analytics/notifications";
import { trackMouseInteraction } from "@renderer/lib/analytics/helpers";
import { NOTIFICATION_EVENTS } from "@renderer/lib/analytics/events";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import type { InboxNotification, InboxNotificationType } from "@shared/types";
import { isScheduleNotification } from "@renderer/features/schedules/lib/schedule-deep-link";
import {
  isAgentMessage,
  isHighPriorityAgentMessage,
} from "@shared/agent-message";
import { AgentSenderLabel } from "./agent-sender-label";

/* ─────────────────────────────────────────────────────────
 * INBOX LAYOUT – centered column aligned with Home/Meetings
 *
 * Structure: filters + list in one scroll column (space-y-6)
 * Typography: text-label (section headers), text-meta (row title), text-micro (meta)
 * Row: px-3 py-2.5, space-y-0.5 (matches MeetingCardMinimal)
 * ───────────────────────────────────────────────────────── */

const LAYOUT = {
  rowPadding: "px-3 py-2.5",
  rowGap: "gap-3",
  iconSizeRow: 18,
  iconBoxSize: "w-8 h-8",
} as const;

type InboxFilter = "all" | "unread";

type DateGroup = "today" | "yesterday" | "this_week" | "older";

interface InboxViewProps {
  onNotificationAction?: (notification: InboxNotification) => void;
}

function getNotificationIcon(
  type: InboxNotificationType,
  notification?: InboxNotification
) {
  const size = LAYOUT.iconSizeRow;
  // An agent message may link to /schedules/…; it still gets the agent icon.
  if (
    type !== "AGENT_MESSAGE" &&
    notification &&
    isScheduleNotification(notification)
  ) {
    const kind =
      notification.metadata &&
      typeof notification.metadata === "object" &&
      typeof notification.metadata.kind === "string"
        ? notification.metadata.kind
        : null;
    return (
      <HugeiconsIcon
        icon={CalendarClockIcon}
        size={size}
        weight="fill"
        className={
          kind === "schedule_run_failed"
            ? "text-[var(--tone-rose)]"
            : "text-[var(--tone-sand)]"
        }
      />
    );
  }

  switch (type) {
    case "TRANSCRIPT_READY":
      return (
        <HugeiconsIcon
          icon={File01Icon}
          size={size}
          weight="fill"
          className="text-[var(--tone-mint)]"
        />
      );
    case "MEETING_COMPLETED":
      return (
        <HugeiconsIcon
          icon={Video02Icon}
          size={size}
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
          size={size}
          weight="fill"
          className="text-[var(--tone-sand)]"
        />
      );
    case "SYNC_COMPLETED":
      return (
        <HugeiconsIcon
          icon={RotateClockwiseIcon}
          size={size}
          weight="fill"
          className="text-[var(--tone-mint)]"
        />
      );
    case "VERCEL_DEPLOY_FAILED":
    case "VERCEL_RUNTIME_ERROR_SPIKE":
      return (
        <HugeiconsIcon
          icon={NineCircleIcon}
          size={size}
          weight="fill"
          className="text-[var(--tone-peach)]"
        />
      );
    case "AGENT_MESSAGE":
      return (
        <HugeiconsIcon
          icon={RoboticIcon}
          size={size}
          weight="fill"
          className={
            notification && isHighPriorityAgentMessage(notification)
              ? "text-[var(--tone-peach)]"
              : "text-[var(--tone-lilac)]"
          }
        />
      );
    default:
      return (
        <HugeiconsIcon
          icon={NineCircleIcon}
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

  if (diffMins < 1) return t("Just now");
  if (diffMins < 60) return t("{count}m ago", { count: diffMins });
  if (diffHours < 24) return t("{count}h ago", { count: diffHours });
  if (diffDays === 1) return t("Yesterday");
  if (diffDays < 7) return t("{count}d ago", { count: diffDays });
  return date.toLocaleDateString(getIntlLocale());
}

function getDateGroup(dateStr: string): DateGroup {
  const date = new Date(dateStr);
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const yesterdayStart = new Date(todayStart);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);
  const weekStart = new Date(todayStart);
  weekStart.setDate(weekStart.getDate() - 7);

  const dateStart = new Date(date);
  dateStart.setHours(0, 0, 0, 0);

  if (dateStart.getTime() >= todayStart.getTime()) return "today";
  if (dateStart.getTime() >= yesterdayStart.getTime()) return "yesterday";
  if (dateStart.getTime() >= weekStart.getTime()) return "this_week";
  return "older";
}

const DATE_GROUP_LABELS: Record<DateGroup, string> = {
  today: t("Today"),
  yesterday: t("Yesterday"),
  this_week: t("This week"),
  older: t("Older"),
};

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
  const { menuOpen, onContextMenu } = useRowContextMenu();
  const markRead = useMarkNotificationsRead();
  const deleteNotification = useDeleteNotification();
  const analyticsEvent = mapInboxNotificationToEvent(notification);
  const analyticsProperties =
    getNotificationAnalyticsProperties(analyticsEvent);
  const fromAgent = isAgentMessage(notification);
  const highPriority = isHighPriorityAgentMessage(notification);

  const handleActivate = (interaction: "mouse" | "keyboard") => {
    trackEvent(NOTIFICATION_EVENTS.CLICKED, analyticsProperties);
    if (interaction === "mouse") {
      trackMouseInteraction("CLICKED", {
        feature: "inbox",
        target: "notification-row",
        notificationId: notification.id,
        notificationType: notification.type,
      });
    }
    onClick();
  };

  const handleMarkRead = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!notification.read) {
      trackMouseInteraction("CLICKED", {
        feature: "inbox",
        target: "notification-mark-read",
        notificationId: notification.id,
        notificationType: notification.type,
      });
      markRead.mutate([notification.id]);
      onMarkRead();
    }
  };

  const handleDelete = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    trackMouseInteraction("CLICKED", {
      feature: "inbox",
      target: "notification-delete",
      notificationId: notification.id,
      notificationType: notification.type,
    });
    trackEvent(NOTIFICATION_EVENTS.DISMISSED, analyticsProperties);
    deleteNotification.mutate(notification.id);
    onDelete();
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => handleActivate("mouse")}
      onContextMenu={(event) =>
        onContextMenu(event, [
          { id: "open", label: t("Open"), run: () => handleActivate("mouse") },
          !notification.read && {
            id: "read",
            label: t("Mark as Read"),
            run: () => handleMarkRead(),
          },
          "separator",
          { id: "delete", label: t("Delete"), run: () => handleDelete() },
        ])
      }
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleActivate("keyboard");
        }
      }}
      onMouseEnter={() => setShowActions(true)}
      onMouseLeave={() => setShowActions(false)}
      className={cn(
        "press-subtle group flex items-start rounded-lg transition-colors",
        LAYOUT.rowGap,
        LAYOUT.rowPadding,
        "hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
        !notification.read && "bg-muted/40",
        menuOpen && "bg-muted"
      )}
    >
      <div
        className={cn(
          "shrink-0 mt-0.5 rounded-lg bg-muted/80 flex items-center justify-center",
          LAYOUT.iconBoxSize
        )}
      >
        {getNotificationIcon(notification.type, notification)}
      </div>
      <div className="flex-1 min-w-0">
        <p
          dir="auto"
          className={cn(
            "text-meta leading-snug",
            notification.read
              ? "text-muted-foreground"
              : "text-foreground font-semibold"
          )}
        >
          {notification.title}
        </p>
        {fromAgent ? (
          <>
            {notification.description && (
              <p
                dir="auto"
                className="text-micro text-muted-foreground mt-0.5 line-clamp-3 whitespace-pre-line break-words"
              >
                {notification.description}
              </p>
            )}
            <p className="text-micro text-muted-foreground mt-0.5 truncate">
              {highPriority && (
                <span className="font-medium text-[var(--tone-peach)]">
                  {t("High priority")} ·{" "}
                </span>
              )}
              <AgentSenderLabel notification={notification} />{" "}
              · <span>{formatNotificationTime(notification.createdAt)}</span>
            </p>
          </>
        ) : (
          <p className="text-micro text-muted-foreground mt-0.5 line-clamp-1">
            {notification.description && (
              <span>
                <bdi>{notification.description}</bdi> ·{" "}
              </span>
            )}
            <span>{formatNotificationTime(notification.createdAt)}</span>
          </p>
        )}
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {!notification.read && (
          <span
            className="h-2 w-2 shrink-0 rounded-full bg-[var(--tone-sky)]"
            aria-hidden="true"
          />
        )}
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
            title={t("Mark as read")}
            aria-label={t("Mark as read")}
          >
            <HugeiconsIcon icon={CheckmarkCircle01Icon} size={14} />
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
          title={t("Delete")}
          aria-label={t("Delete notification")}
        >
          <HugeiconsIcon icon={Delete02Icon} size={14} />
        </button>
      </div>
    </div>
  );
}

export function InboxView({ onNotificationAction }: InboxViewProps) {
  const [filter, setFilter] = useState<InboxFilter>("all");
  const {
    data: notifications = [],
    isLoading,
    isError,
    refetch,
  } = useInboxNotifications({
    unreadOnly: filter === "unread",
  });
  const { data: unreadCount = 0 } = useInboxUnreadCount();
  const markAllAsRead = useMarkAllNotificationsRead();

  useInboxNewNotificationListener();

  const handleNotificationClick = useCallback(
    (notification: InboxNotification) => {
      onNotificationAction?.(notification);
    },
    [onNotificationAction]
  );

  const handleMarkAllRead = () => {
    markAllAsRead.mutate();
  };

  const tabs: TabItem<InboxFilter>[] = [
    { id: "all", label: t("All") },
    {
      id: "unread",
      label: t("Unread"),
      badge:
        unreadCount > 0 ? (unreadCount > 99 ? "99+" : unreadCount) : undefined,
    },
  ];

  const groupedNotifications = useMemo(() => {
    const groups = new Map<DateGroup, InboxNotification[]>();
    const order: DateGroup[] = ["today", "yesterday", "this_week", "older"];

    for (const n of notifications) {
      const group = getDateGroup(n.createdAt);
      const list = groups.get(group) ?? [];
      list.push(n);
      groups.set(group, list);
    }

    return order
      .filter((key) => (groups.get(key)?.length ?? 0) > 0)
      .map((key) => ({ group: key, items: groups.get(key)! }));
  }, [notifications]);

  return (
    <PageScrollLayout>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={tabs}
          activeTab={filter}
          onChange={setFilter}
          ariaLabel={t("Filter notifications")}
        />
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={handleMarkAllRead}
            disabled={markAllAsRead.isPending}
            className="text-sm text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 shrink-0"
          >
            {t("Mark all as read")}
          </button>
        )}
      </div>

      <div>
        {isLoading ? (
          <LoadingState label={t("Loading notifications…")} />
        ) : isError && notifications.length === 0 ? (
          <InlineNotice tone="error">
            <p>{t("Updates could not be loaded.")}</p>
            <button
              type="button"
              className="mt-2 font-medium underline underline-offset-4"
              onClick={() => void refetch()}
            >
              {t("Try again")}
            </button>
          </InlineNotice>
        ) : notifications.length === 0 ? (
          <EmptyState
            icon={TramIcon}
            title={
              filter === "unread"
                ? t("No unread notifications")
                : t("No notifications yet")
            }
            description={
              filter === "unread"
                ? t("You're all caught up")
                : t(
                    "You'll be notified when your meetings are processed and tasks are updated"
                  )
            }
          />
        ) : (
          <div className="w-full space-y-8">
            {groupedNotifications.map(({ group, items }) => (
              <section key={group}>
                <h2 className="text-label mb-3">{DATE_GROUP_LABELS[group]}</h2>
                <div className="space-y-0.5">
                  {items.map((notification) => (
                    <NotificationRow
                      key={notification.id}
                      notification={notification}
                      onClick={() => handleNotificationClick(notification)}
                      onMarkRead={() => {}}
                      onDelete={() => {}}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </PageScrollLayout>
  );
}
