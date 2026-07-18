import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import type {
  ImessageAgentStatus,
  UpdateImessageAgentSettingsInput,
} from "@shared/types";
import { integrationsStatusKeys } from "./use-integrations-status";

export const IMESSAGE_STATUS_POLL_INTERVAL_MS = 5000;

export function getImessageStatusRefetchInterval(
  status: ImessageAgentStatus | undefined,
  hasLocalPendingSetup: boolean
): number | false {
  const hasBackendPendingSetup =
    Boolean(status) &&
    !status?.connected &&
    (status?.enabled || status?.status === "pending_setup");

  return hasBackendPendingSetup || hasLocalPendingSetup
    ? IMESSAGE_STATUS_POLL_INTERVAL_MS
    : false;
}

export const imessageKeys = {
  all: ["imessage"] as const,
  status: () => [...imessageKeys.all, "status"] as const,
};

export function useImessageStatus(options?: {
  /** Poll every 5s while setup is pending so the pane reacts to the user's text. */
  pollWhilePending?: boolean;
  /** An unexpired setup code cached by SidekickView while status is unavailable. */
  hasLocalPendingSetup?: boolean;
}) {
  const pollWhilePending = options?.pollWhilePending ?? false;
  const hasLocalPendingSetup = options?.hasLocalPendingSetup ?? false;
  return useQuery({
    queryKey: imessageKeys.status(),
    queryFn: () => window.collabute.imessage.getStatus(),
    staleTime: 30 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: true,
    refetchInterval: pollWhilePending
      ? (query) =>
          getImessageStatusRefetchInterval(
            query.state.data,
            hasLocalPendingSetup
          )
      : false,
  });
}

function invalidateImessageQueries(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: imessageKeys.status() });
  queryClient.invalidateQueries({
    queryKey: integrationsStatusKeys.snapshot(),
  });
}

export function useCreateImessageSetupCode() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const result = await window.collabute.imessage.createSetupCode();
      if (!result.success) {
        throw new Error(result.error ?? "Failed to create setup code");
      }
      return result;
    },
    onSuccess: () => invalidateImessageQueries(queryClient),
  });
}

export function useUpdateImessageSettings() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (updates: UpdateImessageAgentSettingsInput) =>
      window.collabute.imessage.updateSettings(updates),
    onSuccess: () => invalidateImessageQueries(queryClient),
  });
}

export function useDisableImessage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const result = await window.collabute.imessage.disable();
      if (!result.success) {
        throw new Error(result.error ?? "Failed to disable iMessage Agent");
      }
      return result;
    },
    onSuccess: () => invalidateImessageQueries(queryClient),
  });
}
