import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { INTEGRATION_EVENTS } from "@renderer/lib/analytics/events";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import { integrationsStatusKeys } from "./use-integrations-status";

export const vercelKeys = {
  all: ["vercel"] as const,
  status: () => [...vercelKeys.all, "status"] as const,
};

export function useVercelStatus() {
  return useQuery({
    queryKey: vercelKeys.status(),
    queryFn: () => window.collabute.vercel.getStatus(),
    staleTime: 3 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

export function useConnectVercel() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => window.collabute.vercel.connect(),
    onSuccess: (result) => {
      if (result.success) {
        trackEvent(INTEGRATION_EVENTS.COMPLETED_AUTH, {
          integrationType: "vercel",
        });
        trackEvent(INTEGRATION_EVENTS.COMPLETED_SETUP, {
          integrationType: "vercel",
        });
      }

      queryClient.invalidateQueries({ queryKey: vercelKeys.status() });
      queryClient.invalidateQueries({
        queryKey: integrationsStatusKeys.snapshot(),
      });
    },
    onError: (error) => {
      trackEvent(INTEGRATION_EVENTS.FAILED_AUTH, {
        integrationType: "vercel",
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    },
  });
}

export function useDisconnectVercel() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => window.collabute.vercel.disconnect(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: vercelKeys.status() });
      queryClient.invalidateQueries({
        queryKey: integrationsStatusKeys.snapshot(),
      });
    },
  });
}
