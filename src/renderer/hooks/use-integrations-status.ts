import { useQuery } from "@tanstack/react-query";
import type { IntegrationsStatusSnapshot } from "../../shared/types";

export const integrationsStatusKeys = {
  all: ["integrations-status"] as const,
  snapshot: () => [...integrationsStatusKeys.all, "snapshot"] as const,
};

export async function fetchIntegrationsStatus(): Promise<IntegrationsStatusSnapshot> {
  return window.collabute.integrations.getAllStatuses();
}

export function useIntegrationsStatus() {
  return useQuery({
    queryKey: integrationsStatusKeys.snapshot(),
    queryFn: fetchIntegrationsStatus,
    staleTime: 15 * 1000,
    gcTime: 15 * 60 * 1000, // 15 minutes
    refetchInterval: 15 * 1000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
}
