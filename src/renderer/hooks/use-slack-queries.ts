import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { trackEvent } from "../lib/analytics/tracker";
import { INTEGRATION_EVENTS, SLACK_EVENTS } from "../lib/analytics/events";
import { integrationsStatusKeys } from "./use-integrations-status";

// Query keys
export const slackKeys = {
  all: ["slack"] as const,
  status: () => [...slackKeys.all, "status"] as const,
  channels: () => [...slackKeys.all, "channels"] as const,
  monitors: () => [...slackKeys.all, "monitors"] as const,
  suggestions: {
    all: () => [...slackKeys.all, "suggestions"] as const,
    list: (filters?: { status?: string; contextType?: string; contextId?: string }) =>
      [...slackKeys.suggestions.all(), "list", filters] as const,
    detail: (id: string) => [...slackKeys.suggestions.all(), "detail", id] as const,
    pendingCount: () => [...slackKeys.suggestions.all(), "pending-count"] as const,
    forContext: (contextType: string, contextId: string) =>
      [...slackKeys.suggestions.all(), "context", contextType, contextId] as const,
  },
};

/** Get Slack integration status */
export function useSlackStatus() {
  return useQuery({
    queryKey: slackKeys.status(),
    queryFn: () => window.collabute.slack.getStatus(),
    staleTime: 3 * 60 * 1000, // 3 minutes
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

/** Connect Slack */
export function useConnectSlack() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => window.collabute.slack.connect(),
    onSuccess: () => {
      trackEvent(INTEGRATION_EVENTS.CONNECTED_SLACK, {});
      trackEvent(INTEGRATION_EVENTS.COMPLETED_SETUP, {
        integrationType: "slack",
      });
      queryClient.invalidateQueries({ queryKey: slackKeys.status() });
      queryClient.invalidateQueries({ queryKey: integrationsStatusKeys.snapshot() });
    },
    onError: (error) => {
      trackEvent(INTEGRATION_EVENTS.FAILED_AUTH, {
        integrationType: "slack",
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    },
  });
}

/** Disconnect Slack */
export function useDisconnectSlack() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => window.collabute.slack.disconnect(),
    onSuccess: () => {
      trackEvent(SLACK_EVENTS.DISCONNECTED, {});
      queryClient.invalidateQueries({ queryKey: slackKeys.status() });
      queryClient.invalidateQueries({ queryKey: slackKeys.channels() });
      queryClient.invalidateQueries({ queryKey: slackKeys.suggestions.all() });
      queryClient.invalidateQueries({ queryKey: integrationsStatusKeys.snapshot() });
    },
  });
}

/** Get Slack channels */
export function useSlackChannels() {
  const { data: status } = useSlackStatus();

  return useQuery({
    queryKey: slackKeys.channels(),
    queryFn: () => window.collabute.slack.getChannels(),
    enabled: status?.connected ?? false,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}

// ============================================
// Slack Channel Monitor hooks
// ============================================

/** Get monitored channels */
export function useSlackMonitors() {
  const { data: status } = useSlackStatus();

  return useQuery({
    queryKey: slackKeys.monitors(),
    queryFn: () => window.collabute.slack.monitors.list(),
    enabled: status?.connected ?? false,
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 15 * 60 * 1000,
  });
}

/** Add a channel monitor */
export function useCreateSlackMonitor() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: {
      channelId: string;
      channelName?: string;
      filterKeywords?: string[];
    }) => window.collabute.slack.monitors.create(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: slackKeys.monitors() });
    },
  });
}

/** Update a channel monitor */
export function useUpdateSlackMonitor() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: { isActive?: boolean; filterKeywords?: string[]; monitorThreads?: boolean };
    }) => window.collabute.slack.monitors.update(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: slackKeys.monitors() });
    },
  });
}

/** Delete a channel monitor */
export function useDeleteSlackMonitor() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => window.collabute.slack.monitors.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: slackKeys.monitors() });
    },
  });
}

// ============================================
// Slack Suggestions hooks
// ============================================

/** Fetch slack suggestions with filters */
export function useSlackSuggestions(options?: {
  status?: string;
  contextType?: string;
  contextId?: string;
  limit?: number;
  offset?: number;
}) {
  return useQuery({
    queryKey: slackKeys.suggestions.list(options),
    queryFn: () => window.collabute.slack.suggestions.list(options),
    staleTime: 30 * 1000, // 30 seconds — suggestions can change quickly
    gcTime: 5 * 60 * 1000,
  });
}

/** Get pending suggestions for a specific context */
export function useSlackSuggestionsForContext(contextType: string, contextId: string) {
  return useQuery({
    queryKey: slackKeys.suggestions.forContext(contextType, contextId),
    queryFn: () => window.collabute.slack.suggestions.list({
      status: "pending",
      contextType,
      contextId,
    }),
    enabled: Boolean(contextType && contextId),
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
  });
}

/** Get a single suggestion by ID */
export function useSlackSuggestion(suggestionId: string) {
  return useQuery({
    queryKey: slackKeys.suggestions.detail(suggestionId),
    queryFn: () => window.collabute.slack.suggestions.get(suggestionId),
    enabled: Boolean(suggestionId),
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
  });
}

/** Get pending suggestions count */
export function useSlackSuggestionsPendingCount() {
  return useQuery({
    queryKey: slackKeys.suggestions.pendingCount(),
    queryFn: () => window.collabute.slack.suggestions.getPendingCount(),
    refetchInterval: 30000, // Poll every 30 seconds
  });
}

/** Send (approve) a suggestion */
export function useSendSlackSuggestion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (suggestionId: string) =>
      window.collabute.slack.suggestions.send(suggestionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: slackKeys.suggestions.all() });
    },
  });
}

/** Skip (dismiss) a suggestion */
export function useSkipSlackSuggestion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (suggestionId: string) =>
      window.collabute.slack.suggestions.skip(suggestionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: slackKeys.suggestions.all() });
    },
  });
}

/** Edit a suggestion before sending */
export function useEditSlackSuggestion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      suggestionId,
      edits,
    }: {
      suggestionId: string;
      edits: {
        message?: string;
        recipientId?: string;
        recipientName?: string;
        recipientType?: "user" | "channel";
      };
    }) => window.collabute.slack.suggestions.edit(suggestionId, edits),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: slackKeys.suggestions.detail(variables.suggestionId),
      });
      queryClient.invalidateQueries({ queryKey: slackKeys.suggestions.all() });
    },
  });
}
