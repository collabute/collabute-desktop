import type { TaskProviderType } from "@shared/types";
import { useIntegrationsStatus } from "@renderer/features/integrations/hooks/use-integrations-status";
import { useJiraStatus } from "@renderer/features/integrations/hooks/use-jira-queries";
import { useLinearStatus } from "./use-external-task-queries";

/**
 * Returns the user's currently active task provider type.
 * Prefers Linear if both are connected (matches existing behaviour).
 *
 * Connection prefers the integrations snapshot (prefetched + polled) and
 * falls back to dedicated Linear/Jira status queries. "Not connected" is only
 * definitive after status has resolved — errors / in-flight fetches stay in
 * the loading state so a cached false-negative cannot flash Connect.
 */
export function useActiveTaskProvider(): {
  providerType: TaskProviderType | undefined;
  isConnected: boolean;
  isLoading: boolean;
} {
  const {
    data: integrationsStatus,
    isPending: integrationsPending,
    isError: integrationsError,
  } = useIntegrationsStatus();
  const {
    data: linearStatus,
    isPending: linearPending,
    isFetching: linearFetching,
    isError: linearError,
  } = useLinearStatus();
  const {
    data: jiraStatus,
    isPending: jiraPending,
    isFetching: jiraFetching,
    isError: jiraError,
  } = useJiraStatus();

  // Snapshot is primary; dedicated status fills gaps when snapshot is missing.
  const isLinearConnected =
    integrationsStatus?.linear.connected === true ||
    linearStatus?.connected === true;
  const isJiraConnected =
    integrationsStatus?.jira.connected === true ||
    jiraStatus?.connected === true;
  const isConnected = isLinearConnected || isJiraConnected;

  const dedicatedUnresolved =
    linearPending ||
    jiraPending ||
    linearError ||
    jiraError ||
    (linearFetching && linearStatus?.connected !== true) ||
    (jiraFetching && jiraStatus?.connected !== true);

  const snapshotUnresolved =
    integrationsPending || (integrationsError && integrationsStatus == null);

  const isLoading =
    !isConnected &&
    (snapshotUnresolved ||
      dedicatedUnresolved ||
      (integrationsStatus == null &&
        linearStatus == null &&
        jiraStatus == null));

  const providerType: TaskProviderType | undefined = isLinearConnected
    ? "LINEAR"
    : isJiraConnected
      ? "JIRA"
      : undefined;

  return {
    providerType,
    isConnected,
    isLoading,
  };
}
