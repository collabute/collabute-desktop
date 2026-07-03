import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  NotificationPreferencesResponse,
  UpdateNotificationPreferencesInput,
} from "@shared/types";
import { normalizeNotificationPreferences } from "@renderer/features/settings/lib/notification-preferences";

export const notificationPreferenceKeys = {
  all: ["notification-preferences"] as const,
  current: () => [...notificationPreferenceKeys.all, "current"] as const,
};

export function useNotificationPreferences() {
  return useQuery({
    queryKey: notificationPreferenceKeys.current(),
    queryFn: async (): Promise<NotificationPreferencesResponse> => {
      const preferences = await window.collabute.notificationPreferences.get();
      return normalizeNotificationPreferences(preferences);
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });
}

export function useUpdateNotificationPreferences() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      input: UpdateNotificationPreferencesInput
    ): Promise<NotificationPreferencesResponse> => {
      const preferences =
        await window.collabute.notificationPreferences.update(input);
      return normalizeNotificationPreferences(preferences);
    },
    onSuccess: (preferences) => {
      queryClient.setQueryData(
        notificationPreferenceKeys.current(),
        preferences
      );
      queryClient.invalidateQueries({
        queryKey: notificationPreferenceKeys.current(),
      });
    },
  });
}
