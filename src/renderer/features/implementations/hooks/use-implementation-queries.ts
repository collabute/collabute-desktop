import { t } from "@renderer/lib/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateImplementationInput,
  GithubBranchSummary,
  GithubRepoSummary,
  ImplementationListResult,
  ImplementationReviewInput,
  ImplementationRun,
} from "@shared/types";
import {
  canFollowUpImplementation,
  canReviewImplementationStatus,
  implementationListPollInterval,
  isActiveImplementationStatus,
  isRepoFullName,
  isTerminalImplementationStatus,
} from "@shared/lib/implementation";
import { codingAgentKeys } from "@renderer/features/integrations/hooks/use-coding-agent-queries";
import { integrationsStatusKeys } from "@renderer/features/integrations/hooks/use-integrations-status";

export {
  canFollowUpImplementation,
  canReviewImplementationStatus,
  isActiveImplementationStatus,
  isRepoFullName,
  isTerminalImplementationStatus,
};

export const implementationKeys = {
  all: ["implementations"] as const,
  list: (taskId: string) =>
    [...implementationKeys.all, "list", taskId] as const,
  optimistic: (taskId: string) =>
    [...implementationKeys.all, "optimistic", taskId] as const,
  repos: () => [...implementationKeys.all, "github-repos"] as const,
  branches: (repoFullName: string) =>
    [...implementationKeys.all, "github-branches", repoFullName] as const,
  suggest: (taskId: string, repo?: string | null) =>
    [...implementationKeys.all, "suggest", taskId, repo ?? ""] as const,
  review: (runId: string) =>
    [...implementationKeys.all, "review", runId] as const,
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

export function useGithubBranches(repoFullName: string | null, enabled = true) {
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

export function useImplementationSuggest(
  taskId: string | null,
  repo?: string | null,
  enabled = true
) {
  return useQuery({
    queryKey: implementationKeys.suggest(taskId ?? "", repo),
    queryFn: () =>
      window.collabute.implementations.suggest(taskId!, repo ?? undefined),
    enabled: Boolean(taskId) && enabled,
    staleTime: 60 * 1000,
    gcTime: 15 * 60 * 1000,
    retry: 1,
  });
}

export function useImplementationList(taskId: string | null, enabled = true) {
  const queryClient = useQueryClient();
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
      const optimistic =
        queryClient.getQueryData<OptimisticImplementation | null>(
          implementationKeys.optimistic(taskId ?? "")
        ) ?? null;
      const latest = resolveLatestImplementationRun(
        latestImplementationRun(query.state.data?.items),
        optimistic
      );
      // Runs under review poll slowly so a GitHub review that requests
      // changes shows up without a reload.
      return implementationListPollInterval(latest, Date.now());
    },
    // A hidden window doesn't poll; refetchOnWindowFocus catches up on return.
    refetchIntervalInBackground: false,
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

export function useCancelImplementation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { runId: string; taskId: string }) =>
      window.collabute.implementations.cancel(input.runId),
    // A refused stop usually means the agent finished meanwhile; refetch
    // either way so the row shows where the run really is.
    onSettled: (_result, _error, input) => {
      queryClient.invalidateQueries({
        queryKey: implementationKeys.list(input.taskId),
      });
    },
  });
}

export function useImplementationReview(runId: string | null, enabled = true) {
  return useQuery({
    queryKey: implementationKeys.review(runId ?? ""),
    queryFn: () => window.collabute.implementations.getReview(runId!),
    enabled: Boolean(runId) && enabled,
    staleTime: 15 * 1000,
    gcTime: 15 * 60 * 1000,
    retry: 1,
  });
}

export function useSubmitImplementationReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      input: {
        runId: string;
        taskId: string;
      } & ImplementationReviewInput
    ) =>
      window.collabute.implementations.review(input.runId, {
        action: input.action,
        ...(input.note ? { note: input.note } : {}),
      }),
    onSuccess: (result, input) => {
      queryClient.setQueryData(
        implementationKeys.list(input.taskId),
        (previous: ImplementationListResult | undefined) => {
          if (!previous) return previous;
          return {
            ...previous,
            items: previous.items.map((run) =>
              run.id === result.run.id ? result.run : run
            ),
            pendingProposal: result.proposal,
          };
        }
      );
      queryClient.invalidateQueries({
        queryKey: implementationKeys.list(input.taskId),
      });
      queryClient.invalidateQueries({
        queryKey: implementationKeys.review(input.runId),
      });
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
    // A refused approval usually means the proposal moved on (approved or
    // replaced elsewhere); refetch so the strip shows the real state.
    onError: (_error, input) => {
      queryClient.invalidateQueries({
        queryKey: implementationKeys.list(input.taskId),
      });
    },
  });
}

export function useRejectImplementationProposal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { proposalId: string; taskId: string }) =>
      window.collabute.implementations.rejectProposal(input.proposalId),
    onSettled: (_result, _error, input) => {
      queryClient.invalidateQueries({
        queryKey: implementationKeys.list(input.taskId),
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
      hint: fallback && branch.name === fallback ? t("Default") : undefined,
    }))
    .sort((left, right) => {
      if (left.hint && !right.hint) return -1;
      if (!left.hint && right.hint) return 1;
      return left.label.localeCompare(right.label);
    });
}
