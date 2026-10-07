import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { disconnectedCodingAgentStatus } from "@shared/lib/implementation";
import type {
  CodingAgentConnectInput,
  CodingAgentProvider,
} from "@shared/types";
import { integrationsStatusKeys } from "./use-integrations-status";

export const codingAgentKeys = {
  all: ["coding-agents"] as const,
  status: (provider: CodingAgentProvider) =>
    [...codingAgentKeys.all, provider, "status"] as const,
};

// No "disconnected" placeholder: until the first answer arrives the tile is
// pending, not "Connect".
export function useCodingAgentStatus(provider: CodingAgentProvider) {
  return useQuery({
    queryKey: codingAgentKeys.status(provider),
    queryFn: () => window.collabute.codingAgents.getStatus(provider),
    staleTime: 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: true,
    retry: 1,
  });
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

export function useCodingAgentConnections() {
  const cursorStatusQuery = useCodingAgentStatus("cursor");
  const temboStatusQuery = useCodingAgentStatus("tembo");
  const connectCursor = useConnectCodingAgent("cursor");
  const connectTembo = useConnectCodingAgent("tembo");
  const disconnectCursor = useDisconnectCodingAgent("cursor");
  const disconnectTembo = useDisconnectCodingAgent("tembo");

  return {
    cursorStatus:
      cursorStatusQuery.data ?? disconnectedCodingAgentStatus("cursor"),
    temboStatus:
      temboStatusQuery.data ?? disconnectedCodingAgentStatus("tembo"),
    cursorStatusLoading: cursorStatusQuery.isPending,
    temboStatusLoading: temboStatusQuery.isPending,
    cursorCheckFailed: codingAgentStatusCheckFailed(cursorStatusQuery),
    temboCheckFailed: codingAgentStatusCheckFailed(temboStatusQuery),
    retryCursorStatus: () => void cursorStatusQuery.refetch(),
    retryTemboStatus: () => void temboStatusQuery.refetch(),
    connectCursor,
    connectTembo,
    disconnectCursor,
    disconnectTembo,
  };
}
