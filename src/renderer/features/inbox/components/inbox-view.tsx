import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  CalendarClockIcon,
  Delete02Icon,
  CheckmarkCircle01Icon,
  File01Icon,
  LinerIcon,
  NineCircleIcon,
  RotateClockwiseIcon,
  TramIcon,
  Video02Icon,
} from "@hugeicons/core-free-icons";
import { useState, useCallback, useMemo } from "react";
import { cn } from "@renderer/lib/utils";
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
  useSlackSuggestions,
  useSlackSuggestionsPendingCount,
  useSendSlackSuggestion,
  useSkipSlackSuggestion,
  useEditSlackSuggestion,
  useSnoozeSlackSuggestion,
  useTeamsSuggestions,
  useTeamsSuggestionsPendingCount,
  useSendTeamsSuggestion,
  useDismissTeamsSuggestion,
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

/* ─────────────────────────────────────────────────────────
 * INBOX LAYOUT – centered column aligned with Home/Meetings
 *
 * Structure: filters + list in one scroll column (space-y-6)
 * Typography: text-label (section headers), text-[12px] (row title), text-[10px] (meta)
 * Row: px-3 py-2.5, space-y-0.5 (matches MeetingCardMinimal)
 * ───────────────────────────────────────────────────────── */

const LAYOUT = {
  rowPadding: "px-3 py-2.5",
  rowGap: "gap-3",
  iconSizeRow: 18,
  iconBoxSize: "w-8 h-8",
} as const;

type InboxFilter = "all" | "unread" | "slack" | "teams";

type DateGroup = "today" | "yesterday" | "this_week" | "older";

interface InboxViewProps {
  onNotificationAction?: (notification: InboxNotification) => void;
}

function getNotificationIcon(
  type: InboxNotificationType,
  notification?: InboxNotification
) {
  const size = LAYOUT.iconSizeRow;
  if (notification && isScheduleNotification(notification)) {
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
          kind === "schedule_run_failed" ? "text-red-500" : "text-amber-500"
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
          className="text-emerald-500"
        />
      );
    case "MEETING_COMPLETED":
      return (
        <HugeiconsIcon
          icon={Video02Icon}
          size={size}
          weight="fill"
          className="text-sky-500"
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
          className="text-amber-500"
        />
      );
    case "SYNC_COMPLETED":
      return (
        <HugeiconsIcon
          icon={RotateClockwiseIcon}
          size={size}
          weight="fill"
          className="text-teal-500"
        />
      );
    case "VERCEL_DEPLOY_FAILED":
    case "VERCEL_RUNTIME_ERROR_SPIKE":
      return (
        <HugeiconsIcon
          icon={NineCircleIcon}
          size={size}
          weight="fill"
          className="text-orange-500"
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

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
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
  today: "Today",
  yesterday: "Yesterday",
  this_week: "This week",
  older: "Older",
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
  const markRead = useMarkNotificationsRead();
  const deleteNotification = useDeleteNotification();
  const analyticsEvent = mapInboxNotificationToEvent(notification);
  const analyticsProperties =
    getNotificationAnalyticsProperties(analyticsEvent);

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

  const handleMarkRead = (e: React.MouseEvent) => {
    e.stopPropagation();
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

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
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
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleActivate("keyboard");
        }
      }}
      onMouseEnter={() => setShowActions(true)}
      onMouseLeave={() => setShowActions(false)}
      className={cn(
        "group flex items-start rounded-lg transition-colors cursor-pointer",
        LAYOUT.rowGap,
        LAYOUT.rowPadding,
        "hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
        !notification.read && "bg-muted/40"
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
          className={cn(
            "text-[12px] leading-snug",
            notification.read
              ? "text-muted-foreground"
              : "text-foreground font-semibold"
          )}
        >
          {notification.title}
        </p>
        <p className="text-[10px] text-muted-foreground mt-0.5 line-clamp-1">
          {notification.description && (
            <span>{notification.description} · </span>
          )}
          <span>{formatNotificationTime(notification.createdAt)}</span>
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {!notification.read && (
          <span
            className="h-2 w-2 shrink-0 rounded-full bg-sky-500"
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
            title="Mark as read"
            aria-label="Mark as read"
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
          title="Delete"
          aria-label="Delete notification"
        >
          <HugeiconsIcon icon={Delete02Icon} size={14} />
        </button>
      </div>
    </div>
  );
}

export function InboxView({ onNotificationAction }: InboxViewProps) {
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [hiddenSlackSuggestionIds, setHiddenSlackSuggestionIds] = useState<
    Set<string>
  >(new Set());
  const [hiddenTeamsSuggestionIds, setHiddenTeamsSuggestionIds] = useState<
    Set<string>
  >(new Set());
  const [editingSuggestionId, setEditingSuggestionId] = useState<string | null>(
    null
  );
  const [editedMessage, setEditedMessage] = useState("");
  const [suggestionError, setSuggestionError] = useState<{
    id: string;
    message: string;
  } | null>(null);
  const { data: notifications = [], isLoading } = useInboxNotifications({
    unreadOnly: filter === "unread",
  });
  const { data: unreadCount = 0 } = useInboxUnreadCount();
  const { data: slackPendingCount = 0 } = useSlackSuggestionsPendingCount();
  const { data: slackSuggestionsResponse, isLoading: isSlackLoading } =
    useSlackSuggestions({
      status: "pending",
      limit: 50,
      offset: 0,
    });
  const sendSlackSuggestion = useSendSlackSuggestion();
  const skipSlackSuggestion = useSkipSlackSuggestion();
  const editSlackSuggestion = useEditSlackSuggestion();
  const snoozeSlackSuggestion = useSnoozeSlackSuggestion();
  const { data: teamsPendingCount = 0 } = useTeamsSuggestionsPendingCount();
  const { data: teamsSuggestionsData, isLoading: isTeamsLoading } =
    useTeamsSuggestions({
      status: "pending",
      limit: 50,
    });
  const sendTeamsSuggestion = useSendTeamsSuggestion();
  const dismissTeamsSuggestion = useDismissTeamsSuggestion();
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
    { id: "all", label: "All" },
    {
      id: "unread",
      label: "Unread",
      badge:
        unreadCount > 0 ? (unreadCount > 99 ? "99+" : unreadCount) : undefined,
    },
    {
      id: "slack",
      label: "Slack Suggestions",
      badge:
        slackPendingCount > 0
          ? slackPendingCount > 99
            ? "99+"
            : slackPendingCount
          : undefined,
    },
    {
      id: "teams",
      label: "Teams Suggestions",
      badge:
        teamsPendingCount > 0
          ? teamsPendingCount > 99
            ? "99+"
            : teamsPendingCount
          : undefined,
    },
  ];

  const slackSuggestions = useMemo(() => {
    const suggestions = slackSuggestionsResponse?.suggestions ?? [];
    return suggestions.filter((s) => !hiddenSlackSuggestionIds.has(s.id));
  }, [slackSuggestionsResponse?.suggestions, hiddenSlackSuggestionIds]);

  const teamsSuggestions = useMemo(() => {
    const suggestions = teamsSuggestionsData ?? [];
    return suggestions.filter((s) => !hiddenTeamsSuggestionIds.has(s.id));
  }, [teamsSuggestionsData, hiddenTeamsSuggestionIds]);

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
      <div className="flex items-center justify-between gap-3">
        <Tabs
          tabs={tabs}
          activeTab={filter}
          onChange={setFilter}
          ariaLabel="Filter notifications"
        />
        {filter !== "slack" && filter !== "teams" && unreadCount > 0 && (
          <button
            type="button"
            onClick={handleMarkAllRead}
            disabled={markAllAsRead.isPending}
            className="text-sm text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 shrink-0"
          >
            Mark all as read
          </button>
        )}
      </div>

      <div>
        {filter === "slack" ? (
          isSlackLoading ? (
            <div className="flex flex-col items-center justify-center py-16">
              <HugeiconsIcon
                icon={LinerIcon}
                className="w-8 h-8 animate-spin text-muted-foreground"
              />
              <p className="mt-3 text-sm text-muted-foreground">
                Loading Slack suggestions...
              </p>
            </div>
          ) : slackSuggestions.length === 0 ? (
            <EmptyState
              icon={TramIcon}
              title="No Slack suggestions"
              description="New draft suggestions will appear here for review."
            />
          ) : (
            <section>
              <h2 className="text-label mb-3">Pending Suggestions</h2>
              <div className="space-y-3">
                {slackSuggestions.map((suggestion) => {
                  const metadata = (suggestion.metadata ?? {}) as Record<
                    string,
                    unknown
                  >;
                  const whySuggested =
                    typeof metadata.whySuggested === "string"
                      ? metadata.whySuggested
                      : suggestion.aiReasoning;
                  const isEditing = editingSuggestionId === suggestion.id;

                  return (
                    <article
                      key={suggestion.id}
                      className="rounded-lg border border-border/70 p-3 bg-card"
                    >
                      <div className="flex items-center justify-between gap-3 mb-2">
                        <p className="text-xs text-muted-foreground">
                          To{" "}
                          <span className="text-foreground font-medium">
                            {suggestion.recipientType === "channel"
                              ? `#${suggestion.recipientName}`
                              : suggestion.recipientName}
                          </span>
                        </p>
                        {suggestion.proactiveType && (
                          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                            {suggestion.proactiveType.replaceAll("_", " ")}
                          </span>
                        )}
                      </div>

                      {isEditing ? (
                        <textarea
                          value={editedMessage}
                          onChange={(e) => setEditedMessage(e.target.value)}
                          className="w-full min-h-[88px] rounded-md border border-border bg-background px-2.5 py-2 text-sm"
                        />
                      ) : (
                        <p className="text-sm text-foreground whitespace-pre-wrap">
                          {suggestion.message}
                        </p>
                      )}

                      {whySuggested && (
                        <p className="mt-2 text-xs text-muted-foreground">
                          Why suggested: {whySuggested}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            setSuggestionError(null);
                            setHiddenSlackSuggestionIds((prev) =>
                              new Set(prev).add(suggestion.id)
                            );
                            try {
                              await sendSlackSuggestion.mutateAsync(
                                suggestion.id
                              );
                            } catch (error) {
                              setHiddenSlackSuggestionIds((prev) => {
                                const next = new Set(prev);
                                next.delete(suggestion.id);
                                return next;
                              });
                              setSuggestionError({
                                id: suggestion.id,
                                message:
                                  error instanceof Error
                                    ? error.message
                                    : "Failed to send suggestion",
                              });
                            }
                          }}
                          className="px-2.5 py-1.5 text-xs rounded-md bg-accent/15 text-accent hover:bg-accent/25"
                        >
                          Send
                        </button>

                        {isEditing ? (
                          <button
                            type="button"
                            onClick={async () => {
                              if (!editedMessage.trim()) {
                                setSuggestionError({
                                  id: suggestion.id,
                                  message: "Message cannot be empty",
                                });
                                return;
                              }
                              setSuggestionError(null);
                              try {
                                await editSlackSuggestion.mutateAsync({
                                  suggestionId: suggestion.id,
                                  edits: { message: editedMessage.trim() },
                                });
                                setEditingSuggestionId(null);
                                setEditedMessage("");
                              } catch (error) {
                                setSuggestionError({
                                  id: suggestion.id,
                                  message:
                                    error instanceof Error
                                      ? error.message
                                      : "Failed to update suggestion",
                                });
                              }
                            }}
                            className="px-2.5 py-1.5 text-xs rounded-md border border-border hover:bg-muted"
                          >
                            Save
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSuggestionId(suggestion.id);
                              setEditedMessage(suggestion.message);
                            }}
                            className="px-2.5 py-1.5 text-xs rounded-md border border-border hover:bg-muted"
                          >
                            Edit
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={async () => {
                            setSuggestionError(null);
                            setHiddenSlackSuggestionIds((prev) =>
                              new Set(prev).add(suggestion.id)
                            );
                            try {
                              await skipSlackSuggestion.mutateAsync(
                                suggestion.id
                              );
                            } catch (error) {
                              setHiddenSlackSuggestionIds((prev) => {
                                const next = new Set(prev);
                                next.delete(suggestion.id);
                                return next;
                              });
                              setSuggestionError({
                                id: suggestion.id,
                                message:
                                  error instanceof Error
                                    ? error.message
                                    : "Failed to skip suggestion",
                              });
                            }
                          }}
                          className="px-2.5 py-1.5 text-xs rounded-md border border-border hover:bg-muted"
                        >
                          Skip
                        </button>

                        <button
                          type="button"
                          onClick={async () => {
                            setSuggestionError(null);
                            const until = new Date(
                              Date.now() + 24 * 60 * 60 * 1000
                            ).toISOString();
                            setHiddenSlackSuggestionIds((prev) =>
                              new Set(prev).add(suggestion.id)
                            );
                            try {
                              await snoozeSlackSuggestion.mutateAsync({
                                suggestionId: suggestion.id,
                                until,
                              });
                            } catch (error) {
                              setHiddenSlackSuggestionIds((prev) => {
                                const next = new Set(prev);
                                next.delete(suggestion.id);
                                return next;
                              });
                              setSuggestionError({
                                id: suggestion.id,
                                message:
                                  error instanceof Error
                                    ? error.message
                                    : "Failed to snooze suggestion",
                              });
                            }
                          }}
                          className="px-2.5 py-1.5 text-xs rounded-md border border-border hover:bg-muted"
                        >
                          Snooze 24h
                        </button>
                      </div>
                      {suggestionError?.id === suggestion.id ? (
                        <InlineNotice tone="error" className="mt-3">
                          {suggestionError.message}
                        </InlineNotice>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            </section>
          )
        ) : filter === "teams" ? (
          isTeamsLoading ? (
            <div className="flex flex-col items-center justify-center py-16">
              <HugeiconsIcon
                icon={LinerIcon}
                className="w-8 h-8 animate-spin text-muted-foreground"
              />
              <p className="mt-3 text-sm text-muted-foreground">
                Loading Teams suggestions...
              </p>
            </div>
          ) : teamsSuggestions.length === 0 ? (
            <EmptyState
              icon={TramIcon}
              title="No Teams suggestions"
              description="New draft suggestions will appear here for review."
            />
          ) : (
            <section>
              <h2 className="text-label mb-3">Pending Suggestions</h2>
              <div className="space-y-3">
                {teamsSuggestions.map((suggestion) => (
                  <article
                    key={suggestion.id}
                    className="rounded-lg border border-border/70 p-3 bg-card"
                  >
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <p className="text-xs text-muted-foreground">
                        To{" "}
                        <span className="text-foreground font-medium">
                          {suggestion.recipientType === "channel"
                            ? `#${suggestion.recipientName}`
                            : suggestion.recipientName}
                        </span>
                      </p>
                      {suggestion.suggestionType && (
                        <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                          {suggestion.suggestionType.replaceAll("_", " ")}
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-foreground whitespace-pre-wrap">
                      {suggestion.message}
                    </p>

                    {suggestion.aiReasoning && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        Why suggested: {suggestion.aiReasoning}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          setSuggestionError(null);
                          setHiddenTeamsSuggestionIds((prev) =>
                            new Set(prev).add(suggestion.id)
                          );
                          try {
                            await sendTeamsSuggestion.mutateAsync({
                              suggestionId: suggestion.id,
                            });
                          } catch (error) {
                            setHiddenTeamsSuggestionIds((prev) => {
                              const next = new Set(prev);
                              next.delete(suggestion.id);
                              return next;
                            });
                            setSuggestionError({
                              id: suggestion.id,
                              message:
                                error instanceof Error
                                  ? error.message
                                  : "Failed to send suggestion",
                            });
                          }
                        }}
                        className="px-2.5 py-1.5 text-xs rounded-md bg-accent/15 text-accent hover:bg-accent/25"
                      >
                        Send
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          setSuggestionError(null);
                          setHiddenTeamsSuggestionIds((prev) =>
                            new Set(prev).add(suggestion.id)
                          );
                          try {
                            await dismissTeamsSuggestion.mutateAsync(
                              suggestion.id
                            );
                          } catch (error) {
                            setHiddenTeamsSuggestionIds((prev) => {
                              const next = new Set(prev);
                              next.delete(suggestion.id);
                              return next;
                            });
                            setSuggestionError({
                              id: suggestion.id,
                              message:
                                error instanceof Error
                                  ? error.message
                                  : "Failed to dismiss suggestion",
                            });
                          }
                        }}
                        className="px-2.5 py-1.5 text-xs rounded-md border border-border hover:bg-muted"
                      >
                        Dismiss
                      </button>
                    </div>
                    {suggestionError?.id === suggestion.id ? (
                      <InlineNotice tone="error" className="mt-3">
                        {suggestionError.message}
                      </InlineNotice>
                    ) : null}
                  </article>
                ))}
              </div>
            </section>
          )
        ) : isLoading ? (
          <div className="flex flex-col items-center justify-center py-16">
            <HugeiconsIcon
              icon={LinerIcon}
              className="w-8 h-8 animate-spin text-muted-foreground"
            />
            <p className="mt-3 text-sm text-muted-foreground">
              Loading notifications...
            </p>
          </div>
        ) : notifications.length === 0 ? (
          <EmptyState
            icon={TramIcon}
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
