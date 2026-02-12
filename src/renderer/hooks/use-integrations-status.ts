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
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}
