import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { INTEGRATION_EVENTS, SLACK_EVENTS } from "@renderer/lib/analytics/events";
import { integrationsStatusKeys } from "./use-integrations-status";

// Query keys
export const slackKeys = {
  all: ["slack"] as const,
  status: () => [...slackKeys.all, "status"] as const,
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
      queryClient.invalidateQueries({
        queryKey: integrationsStatusKeys.snapshot(),
      });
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
      queryClient.invalidateQueries({
        queryKey: integrationsStatusKeys.snapshot(),
      });
    },
  });
}
