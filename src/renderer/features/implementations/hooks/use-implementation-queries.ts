import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateImplementationInput,
  GithubBranchSummary,
  GithubRepoSummary,
  ImplementationListResult,
  ImplementationRun,
} from "@shared/types";
import { isRepoFullName } from "@shared/lib/implementation";
import { codingAgentKeys } from "@renderer/features/integrations/hooks/use-coding-agent-queries";
import { integrationsStatusKeys } from "@renderer/features/integrations/hooks/use-integrations-status";

export { isRepoFullName };

export const implementationKeys = {
  all: ["implementations"] as const,
  list: (taskId: string) => [...implementationKeys.all, "list", taskId] as const,
  optimistic: (taskId: string) =>
    [...implementationKeys.all, "optimistic", taskId] as const,
  repos: () => [...implementationKeys.all, "github-repos"] as const,
  branches: (repoFullName: string) =>
    [...implementationKeys.all, "github-branches", repoFullName] as const,
};

function emptyListResult(): ImplementationListResult {
  return {
    items: [],
    pendingProposal: null,
  };
}

function withListResult(
  previous: ImplementationListResult | undefined,
  patch: Partial<ImplementationListResult>
): ImplementationListResult {
  return {
    ...(previous ?? emptyListResult()),
    ...patch,
  };
}

export type OptimisticImplementation = {
  run: ImplementationRun;
  previousRunId: string | null;
};

export const ACTIVE_IMPLEMENTATION_STATUSES = [
  "queued",
  "running",
  "awaiting_pr",
] as const;

export function isActiveImplementationStatus(
  status: ImplementationRun["status"]
): boolean {
  return (ACTIVE_IMPLEMENTATION_STATUSES as readonly string[]).includes(status);
}

export function isTerminalImplementationStatus(
  status: ImplementationRun["status"]
): boolean {
  return status === "pr_ready" || status === "failed" || status === "cancelled";
}

function runTimestamp(run: ImplementationRun): number {
  const updated = Date.parse(run.updatedAt);
  if (!Number.isNaN(updated)) return updated;
  const created = Date.parse(run.createdAt);
  return Number.isNaN(created) ? 0 : created;
}

export function latestImplementationRun(
  runs: ImplementationRun[] | undefined
): ImplementationRun | null {
  if (!runs?.length) return null;
  return runs.reduce((latest, run) =>
    runTimestamp(run) > runTimestamp(latest) ? run : latest
  );
}

export function resolveLatestImplementationRun(
  serverRun: ImplementationRun | null,
  optimistic: OptimisticImplementation | null
): ImplementationRun | null {
  if (!optimistic) return serverRun;
  if (
    serverRun &&
    (serverRun.proposalId === optimistic.run.proposalId ||
      serverRun.id !== optimistic.previousRunId)
  ) {
    return serverRun;
  }
  return optimistic.run;
}

export function useGithubRepos(enabled = true) {
  return useQuery({
    queryKey: implementationKeys.repos(),
    queryFn: () => window.collabute.githubMcp.listRepos(),
    enabled,
    staleTime: 60 * 1000,
    gcTime: 15 * 60 * 1000,
  });
}

export function useGithubBranches(
  repoFullName: string | null,
  enabled = true
) {
  const repo = repoFullName?.trim() ?? "";
  const valid = isRepoFullName(repo);

  return useQuery({
    queryKey: implementationKeys.branches(repo),
    queryFn: () => window.collabute.githubMcp.listBranches(repo),
    enabled: enabled && valid,
    staleTime: 60 * 1000,
    gcTime: 15 * 60 * 1000,
  });
}

export function useImplementationList(taskId: string | null, enabled = true) {
  return useQuery({
    queryKey: implementationKeys.list(taskId ?? ""),
    queryFn: () => window.collabute.implementations.list(taskId!),
    enabled: Boolean(taskId) && enabled,
    staleTime: 15 * 1000,
    gcTime: 15 * 60 * 1000,
    placeholderData: (previousData, previousQuery) => {
      const previousTaskId = previousQuery?.queryKey[2];
      return previousTaskId === (taskId ?? "") ? previousData : undefined;
    },
    refetchInterval: (query) => {
      const latest = latestImplementationRun(query.state.data?.items);
      return latest && isActiveImplementationStatus(latest.status)
        ? 30_000
        : false;
    },
  });
}

export function useImplementationRuns(taskId: string | null, enabled = true) {
  return useImplementationList(taskId, enabled);
}

export function usePendingImplementationProposal(
  taskId: string,
  enabled = true
) {
  const query = useImplementationList(taskId, enabled);
  return {
    ...query,
    data: query.data?.pendingProposal ?? null,
  };
}

export function useOptimisticImplementation(taskId: string) {
  return useQuery({
    queryKey: implementationKeys.optimistic(taskId),
    queryFn: (): OptimisticImplementation | null => null,
    enabled: false,
    staleTime: Infinity,
    gcTime: 15 * 60 * 1000,
  });
}

export function useCreateImplementation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateImplementationInput) =>
      window.collabute.implementations.create(input),
    onSuccess: (result, input) => {
      if (result.autoApproved === true) {
        queryClient.setQueryData(
          implementationKeys.list(input.taskId),
          (previous: ImplementationListResult | undefined) =>
            withListResult(previous, { pendingProposal: null })
        );
        queryClient.invalidateQueries({
          queryKey: implementationKeys.list(input.taskId),
        });
        return;
      }
      queryClient.setQueryData(
        implementationKeys.list(input.taskId),
        (previous: ImplementationListResult | undefined) =>
          withListResult(previous, { pendingProposal: result })
      );
    },
  });
}

export function useApproveImplementationProposal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { proposalId: string; taskId: string }) =>
      window.collabute.implementations.approve(input.proposalId),
    onSuccess: (_result, input) => {
      queryClient.setQueryData(
        implementationKeys.list(input.taskId),
        (previous: ImplementationListResult | undefined) =>
          withListResult(previous, { pendingProposal: null })
      );
      queryClient.invalidateQueries({
        queryKey: implementationKeys.list(input.taskId),
      });
      queryClient.invalidateQueries({ queryKey: codingAgentKeys.all });
      queryClient.invalidateQueries({
        queryKey: integrationsStatusKeys.snapshot(),
      });
    },
  });
}

export function repoOptionsFromList(
  repos: GithubRepoSummary[] | undefined
): { value: string; label: string }[] {
  return (repos ?? [])
    .filter((repo) => isRepoFullName(repo.fullName))
    .map((repo) => ({
      value: repo.fullName,
      label: repo.fullName,
    }));
}

export function branchOptionsFromList(
  branches: GithubBranchSummary[] | undefined,
  defaultBranch?: string | null
): { value: string; label: string; hint?: string }[] {
  const fallback = defaultBranch?.trim() || null;
  return (branches ?? [])
    .map((branch) => ({
      value: branch.name,
      label: branch.name,
      hint: fallback && branch.name === fallback ? "Default" : undefined,
    }))
    .sort((left, right) => {
      if (left.hint && !right.hint) return -1;
      if (!left.hint && right.hint) return 1;
      return left.label.localeCompare(right.label);
    });
}
