import { useMemo } from "react";
import { buildConnectedIntegrationMentionOptions } from "../lib/integration-mentions";
import { useIntegrationsStatus } from "./use-integrations-status";

export function useConnectedIntegrationMentionOptions() {
  const { data: integrationsStatus } = useIntegrationsStatus();

  return useMemo(
    () => buildConnectedIntegrationMentionOptions(integrationsStatus),
    [integrationsStatus]
  );
}
