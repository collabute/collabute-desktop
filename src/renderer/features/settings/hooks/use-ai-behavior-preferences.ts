import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AiBehaviorPreferences,
  UpdateAiBehaviorPreferencesInput,
} from "@shared/types";
import { normalizeAiBehaviorPreferences } from "@renderer/features/settings/lib/ai-behavior-preferences";

export const aiBehaviorPreferenceKeys = {
  all: ["ai-behavior-preferences"] as const,
  current: () => [...aiBehaviorPreferenceKeys.all, "current"] as const,
};

export function useAiBehaviorPreferences() {
  return useQuery({
    queryKey: aiBehaviorPreferenceKeys.current(),
    queryFn: async (): Promise<AiBehaviorPreferences> => {
      const preferences = await window.collabute.behavior.getPreferences();
      return normalizeAiBehaviorPreferences(preferences);
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });
}

export function useUpdateAiBehaviorPreferences() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      updates: UpdateAiBehaviorPreferencesInput
    ): Promise<AiBehaviorPreferences> => {
      const preferences =
        await window.collabute.behavior.updatePreferences(updates);
      return normalizeAiBehaviorPreferences(preferences);
    },
    onSuccess: (preferences) => {
      queryClient.setQueryData(aiBehaviorPreferenceKeys.current(), preferences);
      queryClient.invalidateQueries({
        queryKey: aiBehaviorPreferenceKeys.current(),
      });
    },
  });
}
