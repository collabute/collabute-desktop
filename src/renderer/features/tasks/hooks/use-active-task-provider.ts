import type { TaskDestination, TaskProviderType } from "@shared/types";
import { useIntegrationsStatus } from "@renderer/features/integrations/hooks/use-integrations-status";
import { useOrgSettings } from "@renderer/features/settings/hooks/use-org-settings";
import { useLinearStatus } from "./use-linear-status";

function resolveTaskProvider(
  taskDestination: TaskDestination,
  isLinearConnected: boolean
): TaskProviderType {
  if (taskDestination === "LINEAR" && isLinearConnected) {
    return "LINEAR";
  }

  return "COLLABUTE";
}

/**
 * Returns the org's resolved task provider for listing and approving tasks.
 * Falls back to native Collabute tasks when Linear is not connected.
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

  const taskDestination: TaskDestination =
    orgSettings?.defaultTaskDestination ?? "COLLABUTE";

  const isLinearConnected =
    integrationsStatus?.linear.connected === true ||
    linearStatus?.connected === true;

  const providerType = resolveTaskProvider(taskDestination, isLinearConnected);
  const isNativeTasks = providerType === "COLLABUTE";
  const isConnected = isNativeTasks || isLinearConnected;

  const needsExternalIntegration =
    taskDestination === "LINEAR" && !isLinearConnected;

  const dedicatedUnresolved =
    linearPending ||
    linearError ||
    (linearFetching && linearStatus?.connected !== true);

  const snapshotUnresolved =
    integrationsPending || (integrationsError && integrationsStatus == null);

  const isLoading =
    orgSettingsPending ||
    (needsExternalIntegration &&
      (snapshotUnresolved ||
        dedicatedUnresolved ||
        (integrationsStatus == null && linearStatus == null)));

  return {
    providerType,
    taskDestination,
    isConnected,
    isNativeTasks,
    needsExternalIntegration,
    isLoading,
  };
}
