import type { TaskProviderType } from "@shared/types";
import { useLinearStatus } from "./use-external-task-queries";
import { useJiraStatus } from "@renderer/features/integrations/hooks/use-jira-queries";

/**
 * Returns the user's currently active task provider type.
 * Prefers Linear if both are connected (matches existing behaviour).
 */
export function useActiveTaskProvider(): {
  providerType: TaskProviderType | undefined;
  isLoading: boolean;
} {
  const { data: linearStatus, isLoading: linearLoading } = useLinearStatus();
  const { data: jiraStatus, isLoading: jiraLoading } = useJiraStatus();

  const isLinearConnected = linearStatus?.connected ?? false;
  const isJiraConnected = jiraStatus?.connected ?? false;

  const providerType: TaskProviderType | undefined = isLinearConnected
    ? "LINEAR"
    : isJiraConnected
      ? "JIRA"
      : undefined;

  return {
    providerType,
    isLoading: linearLoading || jiraLoading,
  };
}
