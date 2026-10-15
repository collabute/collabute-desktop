import { useMemo } from "react";
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import {
  disconnectedCodingAgentStatus,
  mapCodingAgentProviders,
} from "@shared/lib/implementation";
import {
  CODING_AGENT_PROVIDERS,
  type CodingAgentConnectInput,
  type CodingAgentConnectionStatus,
  type CodingAgentProvider,
} from "@shared/types";
import { integrationsStatusKeys } from "./use-integrations-status";

export const codingAgentKeys = {
  all: ["coding-agents"] as const,
  status: (provider: CodingAgentProvider) =>
    [...codingAgentKeys.all, provider, "status"] as const,
};

// No "disconnected" placeholder: until the first answer arrives the tile is
// pending, not "Connect".
function codingAgentStatusQuery(provider: CodingAgentProvider) {
  return {
    queryKey: codingAgentKeys.status(provider),
    queryFn: () => window.collabute.codingAgents.getStatus(provider),
    staleTime: 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: true,
    retry: 1,
  };
}

export function useCodingAgentStatus(provider: CodingAgentProvider) {
  return useQuery(codingAgentStatusQuery(provider));
}

export type CodingAgentStatusQuery = UseQueryResult<CodingAgentConnectionStatus>;

/** The status query for every coding agent, keyed by provider. */
export function useCodingAgentStatuses(): Record<
  CodingAgentProvider,
  CodingAgentStatusQuery
> {
  const results = useQueries({
    queries: CODING_AGENT_PROVIDERS.map(codingAgentStatusQuery),
  });
  return mapCodingAgentProviders(
    (provider) => results[CODING_AGENT_PROVIDERS.indexOf(provider)]
  );
}

/**
 * Main maps a 403 to "not connected", so an error here is a failed check.
 * Showing it as disconnected would ask the user to replace a key that works.
 */
export function codingAgentStatusCheckFailed(query: {
  isError: boolean;
  data: unknown;
}): boolean {
  return query.isError && query.data === undefined;
}

export function useConnectCodingAgent(provider: CodingAgentProvider) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CodingAgentConnectInput) =>
      window.collabute.codingAgents.connect(provider, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: codingAgentKeys.status(provider) });
      queryClient.invalidateQueries({ queryKey: integrationsStatusKeys.snapshot() });
    },
  });
}

export function useDisconnectCodingAgent(provider: CodingAgentProvider) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => window.collabute.codingAgents.disconnect(provider),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: codingAgentKeys.status(provider) });
      queryClient.invalidateQueries({ queryKey: integrationsStatusKeys.snapshot() });
    },
  });
}

/** Status and connect/disconnect mutations for every coding agent, by provider. */
export function useCodingAgentConnections() {
  // Mutations can't be built from a list, so one explicit call per provider
  // keeps hook order fixed; the Record type fails to compile for a new one.
  const statusQueries = useCodingAgentStatuses();
  const connect: Record<
    CodingAgentProvider,
    ReturnType<typeof useConnectCodingAgent>
  > = {
    cursor: useConnectCodingAgent("cursor"),
    tembo: useConnectCodingAgent("tembo"),
    devin: useConnectCodingAgent("devin"),
  };
  const disconnect: Record<
    CodingAgentProvider,
    ReturnType<typeof useDisconnectCodingAgent>
  > = {
    cursor: useDisconnectCodingAgent("cursor"),
    tembo: useDisconnectCodingAgent("tembo"),
    devin: useDisconnectCodingAgent("devin"),
  };

  // Memoized on each query's data so effects can depend on `statuses`.
  const { cursor, tembo, devin } = statusQueries;
  const statuses = useMemo<
    Record<CodingAgentProvider, CodingAgentConnectionStatus>
  >(
    () => ({
      cursor: cursor.data ?? disconnectedCodingAgentStatus("cursor"),
      tembo: tembo.data ?? disconnectedCodingAgentStatus("tembo"),
      devin: devin.data ?? disconnectedCodingAgentStatus("devin"),
    }),
    [cursor.data, tembo.data, devin.data]
  );

  return {
    statuses,
    statusLoading: mapCodingAgentProviders(
      (provider) => statusQueries[provider].isPending
    ),
    checkFailed: mapCodingAgentProviders((provider) =>
      codingAgentStatusCheckFailed(statusQueries[provider])
    ),
    retryStatus: (provider: CodingAgentProvider) =>
      void statusQueries[provider].refetch(),
    connect,
    disconnect,
  };
}
