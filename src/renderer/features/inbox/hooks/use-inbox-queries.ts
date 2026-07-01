import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { InboxNotification } from "@shared/types";
import {
  getNotificationAnalyticsProperties,
  mapInboxNotificationToEvent,
  mapNotificationEventToAnalytics,
} from "@renderer/lib/analytics/notifications";
import { trackEvent } from "@renderer/lib/analytics/tracker";

// Query keys
export const inboxKeys = {
  all: ["inbox"] as const,
  list: (filters?: { unreadOnly?: boolean }) =>
    [...inboxKeys.all, "list", filters] as const,
  unreadCount: () => [...inboxKeys.all, "unread-count"] as const,
};

/** Fetch inbox notifications */
export function useInboxNotifications(options?: {
  unreadOnly?: boolean;
  limit?: number;
}) {
  return useQuery({
    queryKey: inboxKeys.list({ unreadOnly: options?.unreadOnly }),
    queryFn: () => window.collabute.inbox.list(options),
    staleTime: 30 * 1000, // 30 seconds — real-time data
    gcTime: 5 * 60 * 1000,
    refetchInterval: 60000, // Refresh every minute
  });
}

/** Get unread notification count */
export function useInboxUnreadCount() {
  return useQuery({
    queryKey: inboxKeys.unreadCount(),
    queryFn: () => window.collabute.inbox.getUnreadCount(),
    staleTime: 15 * 1000, // 15 seconds — badge count needs freshness
    gcTime: 5 * 60 * 1000,
    refetchInterval: 30000, // Refresh every 30 seconds
  });
}

/** Mark notifications as read */
export function useMarkNotificationsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (notificationIds: string[]) =>
      window.collabute.inbox.markRead(notificationIds),
    onMutate: async (notificationIds) => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({ queryKey: inboxKeys.all });

      // Snapshot previous values
      const previousNotifications = queryClient.getQueryData<
        InboxNotification[]
      >(inboxKeys.list());
      const previousUnreadCount = queryClient.getQueryData<number>(
        inboxKeys.unreadCount()
      );

      // Optimistic update - mark as read
      queryClient.setQueryData<InboxNotification[]>(inboxKeys.list(), (old) =>
        old?.map((n) =>
          notificationIds.includes(n.id) ? { ...n, read: true } : n
        )
      );

      // Update unread count
      const newUnreadCount = Math.max(
        0,
        (previousUnreadCount ?? 0) - notificationIds.length
      );
      queryClient.setQueryData(inboxKeys.unreadCount(), newUnreadCount);

      return { previousNotifications, previousUnreadCount };
    },
    onError: (_, __, context) => {
      // Rollback on error
      if (context?.previousNotifications) {
        queryClient.setQueryData(
          inboxKeys.list(),
          context.previousNotifications
        );
      }
      if (context?.previousUnreadCount !== undefined) {
        queryClient.setQueryData(
          inboxKeys.unreadCount(),
          context.previousUnreadCount
        );
      }
    },
    onSettled: () => {
      // Refetch to ensure consistency
      queryClient.invalidateQueries({ queryKey: inboxKeys.all });
    },
  });
}

/** Mark all notifications as read */
export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => window.collabute.inbox.markAllRead(),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: inboxKeys.all });

      const previousNotifications = queryClient.getQueryData<
        InboxNotification[]
      >(inboxKeys.list());
      const previousUnreadCount = queryClient.getQueryData<number>(
        inboxKeys.unreadCount()
      );

      // Optimistic update - mark all as read
      queryClient.setQueryData<InboxNotification[]>(inboxKeys.list(), (old) =>
        old?.map((n) => ({ ...n, read: true }))
      );
      queryClient.setQueryData(inboxKeys.unreadCount(), 0);

      return { previousNotifications, previousUnreadCount };
    },
    onError: (_, __, context) => {
      if (context?.previousNotifications) {
        queryClient.setQueryData(
          inboxKeys.list(),
          context.previousNotifications
        );
      }
      if (context?.previousUnreadCount !== undefined) {
        queryClient.setQueryData(
          inboxKeys.unreadCount(),
          context.previousUnreadCount
        );
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: inboxKeys.all });
    },
  });
}

/** Delete a notification */
export function useDeleteNotification() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (notificationId: string) =>
      window.collabute.inbox.delete(notificationId),
    onMutate: async (notificationId) => {
      await queryClient.cancelQueries({ queryKey: inboxKeys.all });

      const previousNotifications = queryClient.getQueryData<
        InboxNotification[]
      >(inboxKeys.list());

      // Optimistic update - remove notification
      queryClient.setQueryData<InboxNotification[]>(inboxKeys.list(), (old) =>
        old?.filter((n) => n.id !== notificationId)
      );

      // Update unread count if needed
      const deleted = previousNotifications?.find(
        (n) => n.id === notificationId
      );
      if (deleted && !deleted.read) {
        const prevCount =
          queryClient.getQueryData<number>(inboxKeys.unreadCount()) ?? 0;
        queryClient.setQueryData(
          inboxKeys.unreadCount(),
          Math.max(0, prevCount - 1)
        );
      }

      return { previousNotifications };
    },
    onError: (_, __, context) => {
      if (context?.previousNotifications) {
        queryClient.setQueryData(
          inboxKeys.list(),
          context.previousNotifications
        );
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: inboxKeys.all });
    },
  });
}

/** Hook to listen for new inbox notifications via IPC */
export function useInboxNewNotificationListener() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const unsubscribe = window.collabute.inbox.onNewNotification(
      (notification) => {
        // Add new notification to the list
        queryClient.setQueryData<InboxNotification[]>(inboxKeys.list(), (old) =>
          old ? [notification, ...old] : [notification]
        );

        // Increment unread count
        queryClient.setQueryData<number>(
          inboxKeys.unreadCount(),
          (old) => (old ?? 0) + 1
        );

        const analyticsEvent = mapInboxNotificationToEvent(notification);
        const properties = getNotificationAnalyticsProperties(analyticsEvent);
        for (const eventName of mapNotificationEventToAnalytics(analyticsEvent)) {
          trackEvent(eventName, properties);
        }
      }
    );

    return unsubscribe;
  }, [queryClient]);
}
