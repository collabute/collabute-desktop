import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { trackEvent } from "@renderer/lib/analytics/tracker";
import {
  INTEGRATION_EVENTS,
  JIRA_EVENTS,
} from "@renderer/lib/analytics/events";
import { externalTaskKeys } from "@renderer/features/tasks/hooks/use-external-task-queries";
import { integrationsStatusKeys } from "./use-integrations-status";

export const jiraKeys = {
  all: ["jira"] as const,
  status: () => [...jiraKeys.all, "status"] as const,
  projects: () => [...jiraKeys.all, "projects"] as const,
  teamMembers: () => [...jiraKeys.all, "team-members"] as const,
};

export function useJiraStatus() {
  return useQuery({
    queryKey: jiraKeys.status(),
    queryFn: () => window.collabute.jira.getStatus(),
    staleTime: 3 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
    retry: 2,
  });
}

export function useConnectJira() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => window.collabute.jira.connect(),
    onSuccess: () => {
      trackEvent(INTEGRATION_EVENTS.CONNECTED_JIRA, {});
      trackEvent(INTEGRATION_EVENTS.COMPLETED_SETUP, {
        integrationType: "jira",
      });
      queryClient.invalidateQueries({ queryKey: jiraKeys.status() });
      queryClient.invalidateQueries({
        queryKey: integrationsStatusKeys.snapshot(),
      });
    },
    onError: (error) => {
      trackEvent(INTEGRATION_EVENTS.FAILED_AUTH, {
        integrationType: "jira",
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    },
  });
}

export function useDisconnectJira() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => window.collabute.jira.disconnect(),
    onSuccess: () => {
      trackEvent(JIRA_EVENTS.DISCONNECTED, {});
      queryClient.invalidateQueries({ queryKey: jiraKeys.status() });
      queryClient.invalidateQueries({ queryKey: jiraKeys.projects() });
      queryClient.removeQueries({ queryKey: externalTaskKeys.all });
      queryClient.invalidateQueries({
        queryKey: integrationsStatusKeys.snapshot(),
      });
    },
  });
}

export function useJiraProjects(isConnected: boolean) {
  return useQuery({
    queryKey: jiraKeys.projects(),
    queryFn: () => window.collabute.jira.getProjects(),
    enabled: isConnected,
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });
}

export function useSetJiraDefaultProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (projectId: string) =>
      window.collabute.jira.setDefaultProject(projectId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: jiraKeys.status() });
      queryClient.invalidateQueries({
        queryKey: integrationsStatusKeys.snapshot(),
      });
    },
  });
}

export function useJiraTeamMembers(enabled = true) {
  return useQuery({
    queryKey: jiraKeys.teamMembers(),
    queryFn: () => window.collabute.jira.getTeamMembers(),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}
