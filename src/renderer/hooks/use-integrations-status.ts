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
    staleTime: 3 * 60 * 1000, // 3 minutes — integration status rarely changes
    gcTime: 15 * 60 * 1000, // 15 minutes
    refetchOnWindowFocus: true, // refresh on focus instead of manual listener
    refetchOnReconnect: true,
  });
}
