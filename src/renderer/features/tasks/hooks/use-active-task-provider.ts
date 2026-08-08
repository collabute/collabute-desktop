import type { TaskDestination, TaskProviderType } from "@shared/types";
import { useIntegrationsStatus } from "@renderer/features/integrations/hooks/use-integrations-status";
import { useJiraStatus } from "@renderer/features/integrations/hooks/use-jira-queries";
import { useOrgSettings } from "@renderer/features/settings/hooks/use-org-settings";
import { useLinearStatus } from "./use-external-task-queries";

function resolveTaskProvider(
  taskDestination: TaskDestination,
  isLinearConnected: boolean,
  isJiraConnected: boolean
): TaskProviderType {
  if (taskDestination === "COLLABUTE") {
    return "COLLABUTE";
  }

  if (taskDestination === "LINEAR" && isLinearConnected) {
    return "LINEAR";
  }

  if (taskDestination === "JIRA" && isJiraConnected) {
    return "JIRA";
  }

  if (isLinearConnected) {
    return "LINEAR";
  }

  if (isJiraConnected) {
    return "JIRA";
  }

  return "COLLABUTE";
}

/**
 * Returns the org's resolved task provider for listing and approving tasks.
 * Falls back to native Collabute tasks when no external integration is connected.
 */
export function useActiveTaskProvider(): {
  providerType: TaskProviderType;
  taskDestination: TaskDestination;
  isConnected: boolean;
  isNativeTasks: boolean;
  needsExternalIntegration: boolean;
  isLoading: boolean;
} {
  const { data: orgSettings, isPending: orgSettingsPending } = useOrgSettings();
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

  const taskDestination: TaskDestination =
    orgSettings?.defaultTaskDestination ?? "COLLABUTE";

  const isLinearConnected =
    integrationsStatus?.linear.connected === true ||
    linearStatus?.connected === true;
  const isJiraConnected =
    integrationsStatus?.jira.connected === true ||
    jiraStatus?.connected === true;

  const providerType = resolveTaskProvider(
    taskDestination,
    isLinearConnected,
    isJiraConnected
  );
  const isNativeTasks = providerType === "COLLABUTE";
  const isConnected =
    isNativeTasks || isLinearConnected || isJiraConnected;

  const needsExternalIntegration =
    (taskDestination === "LINEAR" && !isLinearConnected) ||
    (taskDestination === "JIRA" && !isJiraConnected);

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
    orgSettingsPending ||
    (needsExternalIntegration &&
      !isLinearConnected &&
      !isJiraConnected &&
      (snapshotUnresolved ||
        dedicatedUnresolved ||
        (integrationsStatus == null &&
          linearStatus == null &&
          jiraStatus == null)));

  return {
    providerType,
    taskDestination,
    isConnected,
    isNativeTasks,
    needsExternalIntegration,
    isLoading,
  };
}
