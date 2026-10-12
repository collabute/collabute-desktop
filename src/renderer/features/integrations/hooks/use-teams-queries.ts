import { t } from "@renderer/lib/i18n";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  TeamsProactiveConfig,
  TeamsProactiveRunInput,
} from "@shared/types";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import {
  INTEGRATION_EVENTS,
  TEAMS_EVENTS,
} from "@renderer/lib/analytics/events";
import { integrationsStatusKeys } from "./use-integrations-status";

// Query keys
export const teamsKeys = {
  all: ["teams"] as const,
  status: () => [...teamsKeys.all, "status"] as const,
  teams: () => [...teamsKeys.all, "teams"] as const,
  channels: (teamId?: string) =>
    [...teamsKeys.all, "channels", teamId ?? "all"] as const,
  monitors: () => [...teamsKeys.all, "monitors"] as const,
  suggestions: {
    all: () => [...teamsKeys.all, "suggestions"] as const,
    list: (filters?: { status?: string }) =>
      [...teamsKeys.suggestions.all(), "list", filters] as const,
    pendingCount: () =>
      [...teamsKeys.suggestions.all(), "pending-count"] as const,
  },
  proactive: {
    config: () => [...teamsKeys.all, "proactive", "config"] as const,
  },
};

/** Get Microsoft Teams integration status */
export function useTeamsStatus() {
  return useQuery({
    queryKey: teamsKeys.status(),
    queryFn: () => window.collabute.teams.getStatus(),
    staleTime: 3 * 60 * 1000, // 3 minutes
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

/** Connect Microsoft Teams */
export function useConnectTeams() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => window.collabute.teams.connect(),
    onSuccess: () => {
      trackEvent(INTEGRATION_EVENTS.CONNECTED_TEAMS, {});
      trackEvent(INTEGRATION_EVENTS.COMPLETED_SETUP, {
        integrationType: "microsoft_teams",
      });
      queryClient.invalidateQueries({ queryKey: teamsKeys.status() });
      queryClient.invalidateQueries({
        queryKey: integrationsStatusKeys.snapshot(),
      });
    },
    onError: (error) => {
      trackEvent(INTEGRATION_EVENTS.FAILED_AUTH, {
        integrationType: "microsoft_teams",
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    },
  });
}

/** Disconnect Microsoft Teams */
export function useDisconnectTeams() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => window.collabute.teams.disconnect(),
    onSuccess: () => {
      trackEvent(TEAMS_EVENTS.DISCONNECTED, {});
      queryClient.invalidateQueries({ queryKey: teamsKeys.all });
      queryClient.invalidateQueries({
        queryKey: integrationsStatusKeys.snapshot(),
      });
    },
  });
}

/** Get Teams the tenant has (team → channel hierarchy) */
export function useTeamsTeams() {
  const { data: status } = useTeamsStatus();

  return useQuery({
    queryKey: teamsKeys.teams(),
    queryFn: () => window.collabute.teams.getTeams(),
    enabled: status?.connected ?? false,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}

/** Get Teams channels (optionally scoped to one team) */
export function useTeamsChannels(teamId?: string) {
  const { data: status } = useTeamsStatus();

  return useQuery({
    queryKey: teamsKeys.channels(teamId),
    queryFn: () => window.collabute.teams.getChannels(teamId),
    enabled: status?.connected ?? false,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}

// ============================================
// Teams Channel Monitor hooks
// ============================================

/** Get monitored channels */
export function useTeamsMonitors() {
  const { data: status } = useTeamsStatus();

  return useQuery({
    queryKey: teamsKeys.monitors(),
    queryFn: () => window.collabute.teams.monitors.list(),
    enabled: status?.connected ?? false,
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 15 * 60 * 1000,
  });
}

/** Add a channel monitor */
export function useCreateTeamsMonitor() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: {
      teamId: string;
      teamName?: string;
      channelId: string;
      channelName?: string;
      filterKeywords?: string[];
    }) => window.collabute.teams.monitors.create(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teamsKeys.monitors() });
    },
  });
}

/** Update a channel monitor */
export function useUpdateTeamsMonitor() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: {
        isActive?: boolean;
        filterKeywords?: string[];
        monitorThreads?: boolean;
      };
    }) => window.collabute.teams.monitors.update(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teamsKeys.monitors() });
    },
  });
}

/** Delete a channel monitor */
export function useDeleteTeamsMonitor() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => window.collabute.teams.monitors.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teamsKeys.monitors() });
    },
  });
}

// ============================================
// Teams Suggestions hooks
// ============================================

/** Fetch Teams suggestions with filters */
export function useTeamsSuggestions(options?: {
  status?: string;
  limit?: number;
}) {
  return useQuery({
    queryKey: teamsKeys.suggestions.list(options),
    queryFn: () => window.collabute.teams.suggestions.list(options),
    staleTime: 30 * 1000, // 30 seconds — suggestions can change quickly
    gcTime: 5 * 60 * 1000,
  });
}

/** Get pending suggestions count */
export function useTeamsSuggestionsPendingCount() {
  return useQuery({
    queryKey: teamsKeys.suggestions.pendingCount(),
    queryFn: () => window.collabute.teams.suggestions.getPendingCount(),
    refetchInterval: 30000, // Poll every 30 seconds
  });
}

/** Send (approve) a suggestion */
export function useSendTeamsSuggestion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      suggestionId,
      messageOverride,
    }: {
      suggestionId: string;
      messageOverride?: string;
    }) => {
      const result = await window.collabute.teams.suggestions.send(
        suggestionId,
        messageOverride
      );
      if (!result.success) {
        throw new Error(result.error ?? "Failed to send Teams suggestion");
      }
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teamsKeys.suggestions.all() });
    },
  });
}

/** Dismiss a suggestion */
export function useDismissTeamsSuggestion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (suggestionId: string) => {
      const result =
        await window.collabute.teams.suggestions.dismiss(suggestionId);
      if (!result.success) {
        throw new Error(t("Failed to dismiss Teams suggestion"));
      }
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teamsKeys.suggestions.all() });
    },
  });
}

/** Get Teams proactive configuration */
export function useTeamsProactiveConfig() {
  return useQuery({
    queryKey: teamsKeys.proactive.config(),
    queryFn: () => window.collabute.teams.proactive.getConfig(),
    staleTime: 60 * 1000,
  });
}

/** Update Teams proactive configuration */
export function useUpdateTeamsProactiveConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (updates: Partial<TeamsProactiveConfig>) =>
      window.collabute.teams.proactive.updateConfig(updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teamsKeys.proactive.config() });
    },
  });
}

/** Trigger a proactive Teams workflow */
export function useRunTeamsProactive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TeamsProactiveRunInput) =>
      window.collabute.teams.proactive.run(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: teamsKeys.suggestions.all() });
      queryClient.invalidateQueries({
        queryKey: teamsKeys.suggestions.pendingCount(),
      });
    },
  });
}
