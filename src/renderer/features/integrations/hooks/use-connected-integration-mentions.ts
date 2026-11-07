import { useMemo } from "react";
import { buildConnectedIntegrationMentionOptions } from "@renderer/features/chat/lib/integration-mentions";
import {
  PASSIVE_INTEGRATIONS_STATUS,
  useIntegrationsStatus,
} from "./use-integrations-status";

export function useConnectedIntegrationMentionOptions() {
  const { data: integrationsStatus } = useIntegrationsStatus(
    PASSIVE_INTEGRATIONS_STATUS
  );

  return useMemo(
    () => buildConnectedIntegrationMentionOptions(integrationsStatus),
    [integrationsStatus]
  );
}
