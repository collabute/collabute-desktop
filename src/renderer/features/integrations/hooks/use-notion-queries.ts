import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { INTEGRATION_EVENTS } from "@renderer/lib/analytics/events";
import { integrationsStatusKeys } from "./use-integrations-status";

// Query keys
export const notionKeys = {
  all: ["notion"] as const,
  status: () => [...notionKeys.all, "status"] as const,
};

/** Get Notion integration status */
export function useNotionStatus() {
  return useQuery({
    queryKey: notionKeys.status(),
    queryFn: () => window.collabute.notion.getStatus(),
    staleTime: 3 * 60 * 1000, // 3 minutes
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

/** Connect Notion (opens browser OAuth, resolves once connected) */
export function useConnectNotion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => window.collabute.notion.connect(),
    onSuccess: () => {
      trackEvent(INTEGRATION_EVENTS.COMPLETED_SETUP, {
        integrationType: "notion",
      });
      queryClient.invalidateQueries({ queryKey: notionKeys.status() });
      queryClient.invalidateQueries({
        queryKey: integrationsStatusKeys.snapshot(),
      });
    },
    onError: (error) => {
      trackEvent(INTEGRATION_EVENTS.FAILED_AUTH, {
        integrationType: "notion",
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    },
  });
}

/** Disconnect Notion */
export function useDisconnectNotion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => window.collabute.notion.disconnect(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notionKeys.status() });
      queryClient.invalidateQueries({
        queryKey: integrationsStatusKeys.snapshot(),
      });
    },
  });
}
