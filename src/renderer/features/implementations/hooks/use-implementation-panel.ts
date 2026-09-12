import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type {
  CodingAgentProvider,
  ImplementationProposal,
  ImplementationRun,
} from "@shared/types";
import { useCodingAgentStatus } from "@renderer/features/integrations/hooks/use-coding-agent-queries";
import { useGithubMcpStatus } from "@renderer/features/integrations/hooks/use-mcp-provider-queries";
import { resolveImplementationBranch } from "@shared/lib/implementation";
import { cleanIpcErrorMessage } from "@renderer/lib/ipc-error";
import type { ConfirmStripMissing } from "../components/confirm-strip";
import { useCanUseCodingAgent } from "./use-coding-agent-access";
import {
  implementationKeys,
  isRepoFullName,
  isTerminalImplementationStatus,
  latestImplementationRun,
  branchOptionsFromList,
  repoOptionsFromList,
  resolveLatestImplementationRun,
  useApproveImplementationProposal,
  useCreateImplementation,
  useGithubBranches,
  useGithubRepos,
  useImplementationList,
  useOptimisticImplementation,
} from "./use-implementation-queries";

export type ImplementationPanelPhase =
  | "idle"
  | "confirming"
  | "approving"
  | "run";

function createOptimisticRun(input: {
  taskId: string;
  provider: CodingAgentProvider;
  repo: string;
  branch?: string | null;
  proposalId?: string;
}): ImplementationRun {
  const now = new Date().toISOString();
  return {
    id: `pending:${input.taskId}`,
    taskId: input.taskId,
    proposalId: input.proposalId ?? "",
    provider: input.provider,
    status: "queued",
    repoFullName: input.repo,
    branch: input.branch ?? null,
    prUrl: null,
    externalRunId: null,
    error: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function useImplementationPanel(options: {
  taskId: string;
  taskKey?: string | null;
  enabled: boolean;
  initiallyOpen?: boolean;
  suggestedRepo?: string | null;
  suggestedProvider?: CodingAgentProvider | null;
  suggestedBranch?: string | null;
}) {
  const queryClient = useQueryClient();
  const taskIdRef = useRef(options.taskId);
  const inFlightRef = useRef(false);
  const dismissedProposalIdRef = useRef<string | null>(null);
  taskIdRef.current = options.taskId;

  const access = useCanUseCodingAgent();
  const githubStatus = useGithubMcpStatus();
  const cursorStatus = useCodingAgentStatus("cursor");
  const temboStatus = useCodingAgentStatus("tembo");
  const githubConnected = githubStatus.data?.connected === true;
  const cursorConnected = cursorStatus.data?.connected === true;
  const temboConnected = temboStatus.data?.connected === true;
  const cursorReady = access.canUseCursor && cursorConnected;
  const temboReady = access.canUseTembo && temboConnected;

  const reposQuery = useGithubRepos(
    options.enabled && githubConnected && access.canUse
  );
  const listQuery = useImplementationList(options.taskId, options.enabled);
  const optimisticQuery = useOptimisticImplementation(options.taskId);
  const createMutation = useCreateImplementation();
  const approveMutation = useApproveImplementationProposal();

  const serverRun = latestImplementationRun(listQuery.data?.items);
  const proposal = listQuery.data?.pendingProposal ?? null;
  const listedRepos = useMemo(
    () => repoOptionsFromList(reposQuery.data),
    [reposQuery.data]
  );
  const repoDefaultBranches = useMemo(() => {
    const branches = new Map<string, string>();
    for (const listed of reposQuery.data ?? []) {
      const defaultBranch = listed.defaultBranch?.trim();
      if (defaultBranch) {
        branches.set(listed.fullName, defaultBranch);
      }
    }
    return branches;
  }, [reposQuery.data]);

  const suggestedRepo = options.suggestedRepo?.trim() ?? "";
  const defaultRepo = isRepoFullName(suggestedRepo) ? suggestedRepo : null;
  const suggestedBranch = options.suggestedBranch ?? undefined;
  const suggestedProvider = options.suggestedProvider ?? null;

  const defaultProvider = useMemo<CodingAgentProvider | null>(() => {
    if (suggestedProvider === "cursor" && cursorReady) {
      return "cursor";
    }
    if (suggestedProvider === "tembo" && temboReady) {
      return "tembo";
    }
    if (cursorReady && cursorStatus.data?.isDefault) return "cursor";
    if (temboReady && temboStatus.data?.isDefault) return "tembo";
    if (cursorReady) return "cursor";
    if (temboReady) return "tembo";
    return null;
  }, [
    cursorReady,
    temboReady,
    cursorStatus.data?.isDefault,
    suggestedProvider,
    temboStatus.data?.isDefault,
  ]);

  const [phase, setPhase] = useState<ImplementationPanelPhase>(
    options.initiallyOpen ? "confirming" : "idle"
  );
  const [repo, setRepo] = useState<string | null>(defaultRepo);
  const [branch, setBranch] = useState(suggestedBranch ?? "");
  const [provider, setProvider] = useState<CodingAgentProvider | null>(
    defaultProvider
  );
  const [error, setError] = useState<string | null>(null);
  const branchRepoRef = useRef<string | null>(defaultRepo);
  const branchesQuery = useGithubBranches(
    repo,
    options.enabled && githubConnected && access.canUse
  );

  useEffect(() => {
    dismissedProposalIdRef.current = null;
    setPhase(options.initiallyOpen ? "confirming" : "idle");
    setError(null);
    setRepo(defaultRepo);
    setBranch(suggestedBranch ?? "");
    setProvider(defaultProvider);
    branchRepoRef.current = defaultRepo;
    // Defaults are snapshotted at task switch; late connection/repo
    // suggestions are applied by the fill-in effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- task identity only
  }, [options.taskId]);

  useEffect(() => {
    setRepo((current) => current ?? defaultRepo);
  }, [defaultRepo]);

  useEffect(() => {
    setProvider((current) => current ?? defaultProvider);
  }, [defaultProvider]);

  useEffect(() => {
    if (options.initiallyOpen) {
      setPhase((current) => (current === "idle" ? "confirming" : current));
    }
  }, [options.initiallyOpen]);

  useEffect(() => {
    if (!proposal || proposal.taskId !== options.taskId) return;
    if (proposal.autoApproved === true) return;
    if (dismissedProposalIdRef.current === proposal.proposalId) return;
    setRepo(proposal.repoFullName);
    setProvider(proposal.provider);
    setBranch(proposal.branch);
    branchRepoRef.current = proposal.repoFullName;
    setPhase("approving");
  }, [options.taskId, proposal]);

  const latestRun = resolveLatestImplementationRun(
    serverRun,
    optimisticQuery.data ?? null
  );
  const repoDefaultBranch = repo
    ? (repoDefaultBranches.get(repo) ?? null)
    : null;
  const listedBranches = branchesQuery.data;
  const branchOptions = useMemo(
    () => branchOptionsFromList(listedBranches, repoDefaultBranch),
    [listedBranches, repoDefaultBranch]
  );

  useEffect(() => {
    if (!repo) return;
    const repoChanged = branchRepoRef.current !== repo;
    branchRepoRef.current = repo;
    setBranch((current) => {
      if (!repoChanged && current.trim()) return current;
      return (
        resolveImplementationBranch({
          suggested: repo === defaultRepo ? suggestedBranch : null,
          repoDefault: repoDefaultBranch,
          lastRun: latestRun?.repoFullName === repo ? latestRun.branch : null,
        }) ?? (repoChanged ? "" : current)
      );
    });
  }, [
    defaultRepo,
    latestRun?.branch,
    latestRun?.repoFullName,
    repo,
    repoDefaultBranch,
    suggestedBranch,
  ]);

  useEffect(() => {
    if (!repo || !listedBranches) return;
    const names = new Set(listedBranches.map((item) => item.name));
    setBranch((current) => {
      const trimmed = current.trim();
      if (trimmed && names.has(trimmed)) return current;
      const preferred = resolveImplementationBranch({
        suggested: repo === defaultRepo ? suggestedBranch : null,
        repoDefault: repoDefaultBranch,
        lastRun: latestRun?.repoFullName === repo ? latestRun.branch : null,
      });
      if (preferred && names.has(preferred)) return preferred;
      return listedBranches[0]?.name ?? "";
    });
  }, [
    defaultRepo,
    latestRun?.branch,
    latestRun?.repoFullName,
    listedBranches,
    repo,
    repoDefaultBranch,
    suggestedBranch,
  ]);

  useEffect(() => {
    const optimistic = optimisticQuery.data;
    if (!optimistic || !serverRun) return;
    const replaced =
      serverRun.proposalId === optimistic.run.proposalId ||
      serverRun.id !== optimistic.previousRunId;
    if (!replaced) return;
    queryClient.setQueryData(
      implementationKeys.optimistic(options.taskId),
      null
    );
  }, [optimisticQuery.data, options.taskId, queryClient, serverRun]);

  useEffect(() => {
    if (!optimisticQuery.data) return;
    const timer = window.setInterval(() => {
      void listQuery.refetch();
    }, 2000);
    return () => window.clearInterval(timer);
  }, [listQuery.refetch, optimisticQuery.data]);

  const connectionsReady =
    !githubStatus.isLoading &&
    !cursorStatus.isLoading &&
    !temboStatus.isLoading;
  const reposReady = !githubConnected || !reposQuery.isLoading;
  const isResolving = access.isLoading || !connectionsReady || !reposReady;

  const missing = useMemo<ConfirmStripMissing>(() => {
    if (isResolving) return null;
    if (!githubConnected) return "github";
    if (!cursorReady && !temboReady) return "coding_agent";
    if (listedRepos.length === 0) return "repos";
    return null;
  }, [
    cursorReady,
    temboReady,
    githubConnected,
    isResolving,
    listedRepos.length,
  ]);

  const repoOptions = useMemo(() => {
    if (repo && !listedRepos.some((option) => option.value === repo)) {
      return [{ value: repo, label: repo }, ...listedRepos];
    }
    return listedRepos;
  }, [listedRepos, repo]);

  const providerOptions = useMemo(
    () => [
      ...(access.canUseCursor
        ? [
            {
              value: "cursor" as const,
              label: "Cursor",
              connected: cursorConnected,
            },
          ]
        : []),
      ...(access.canUseTembo
        ? [
            {
              value: "tembo" as const,
              label: "Tembo",
              connected: temboConnected,
            },
          ]
        : []),
    ],
    [
      access.canUseCursor,
      access.canUseTembo,
      cursorConnected,
      temboConnected,
    ]
  );

  const title = options.taskKey
    ? `Implement ${options.taskKey}`
    : "Implement this task";

  const consequence =
    phase === "approving" && repo && provider
      ? `${title} on ${repo} with ${provider === "tembo" ? "Tembo" : "Cursor"}.`
      : undefined;

  const showRunRow =
    Boolean(latestRun) && phase !== "confirming" && phase !== "approving";

  const canOfferImplementAgain =
    !latestRun || isTerminalImplementationStatus(latestRun.status);

  const toolbarHidden = phase === "confirming" || phase === "approving";

  const beginLaunch = useCallback(
    (nextProposal: ImplementationProposal, previousRunId: string | null) => {
      if (!options.taskId) return;
      queryClient.setQueryData(implementationKeys.optimistic(options.taskId), {
        run: createOptimisticRun({
          taskId: nextProposal.taskId,
          provider: nextProposal.provider,
          repo: nextProposal.repoFullName,
          branch: nextProposal.branch || suggestedBranch,
          proposalId: nextProposal.proposalId,
        }),
        previousRunId,
      });
      setPhase("run");
    },
    [options.taskId, queryClient, suggestedBranch]
  );

  const hasPendingApproval =
    Boolean(proposal) &&
    proposal?.taskId === options.taskId &&
    proposal.autoApproved !== true;

  const openStrip = useCallback(() => {
    dismissedProposalIdRef.current = null;
    setError(null);
    if (hasPendingApproval && proposal) {
      setRepo(proposal.repoFullName);
      setProvider(proposal.provider);
      setBranch(proposal.branch);
      branchRepoRef.current = proposal.repoFullName;
      setPhase("approving");
      return;
    }
    if (latestRun) {
      setRepo(latestRun.repoFullName);
      setProvider(latestRun.provider);
      if (latestRun.branch) {
        setBranch(latestRun.branch);
        branchRepoRef.current = latestRun.repoFullName;
      }
    }
    setPhase("confirming");
  }, [hasPendingApproval, latestRun, proposal]);

  const cancelStrip = useCallback(() => {
    if (proposal?.proposalId) {
      dismissedProposalIdRef.current = proposal.proposalId;
    }
    setError(null);
    setPhase(latestRun ? "run" : "idle");
  }, [latestRun, proposal?.proposalId]);

  const implement = useCallback(async () => {
    if (!access.canUse || access.isLoading) return;
    if (!provider || !repo) return;
    if (!isRepoFullName(repo)) {
      setError("Use owner/name.");
      return;
    }
    if (hasPendingApproval && proposal) {
      setRepo(proposal.repoFullName);
      setProvider(proposal.provider);
      setBranch(proposal.branch);
      branchRepoRef.current = proposal.repoFullName;
      setPhase("approving");
      return;
    }
    const resolvedBranch = resolveImplementationBranch({
      requested: branch,
      suggested: suggestedBranch,
      repoDefault: repoDefaultBranch,
      lastRun: latestRun?.branch,
    });
    if (!resolvedBranch) {
      setError("Choose a branch.");
      return;
    }
    const launchedFor = options.taskId;
    const previousRunId = serverRun?.id ?? null;
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setError(null);
    try {
      const created = await createMutation.mutateAsync({
        taskId: launchedFor,
        provider,
        repo,
        branch: resolvedBranch,
      });
      if (taskIdRef.current !== launchedFor) return;
      if (created.autoApproved === true) {
        beginLaunch(created, previousRunId);
        return;
      }
      setPhase("approving");
    } catch (cause) {
      if (taskIdRef.current !== launchedFor) return;
      const message = cleanIpcErrorMessage(cause);
      setError(
        message.includes("No base branch specified")
          ? "Choose a branch."
          : message
      );
    } finally {
      inFlightRef.current = false;
    }
  }, [
    access.canUse,
    access.isLoading,
    beginLaunch,
    branch,
    createMutation,
    hasPendingApproval,
    latestRun?.branch,
    options.taskId,
    proposal,
    suggestedBranch,
    provider,
    repo,
    repoDefaultBranch,
    serverRun?.id,
  ]);

  const approve = useCallback(async () => {
    if (!access.canUse || access.isLoading) return;
    if (!proposal?.proposalId || proposal.autoApproved === true) {
      setError("Nothing to approve.");
      return;
    }
    if (proposal.taskId !== options.taskId) {
      setError("This confirmation is for a different task.");
      return;
    }
    const launchedFor = options.taskId;
    const previousRunId = serverRun?.id ?? null;
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setError(null);
    try {
      await approveMutation.mutateAsync({
        proposalId: proposal.proposalId,
        taskId: launchedFor,
      });
      if (taskIdRef.current !== launchedFor) return;
      beginLaunch(proposal, previousRunId);
    } catch (cause) {
      if (taskIdRef.current !== launchedFor) return;
      setError(cleanIpcErrorMessage(cause));
    } finally {
      inFlightRef.current = false;
    }
  }, [
    access.canUse,
    access.isLoading,
    approveMutation,
    beginLaunch,
    options.taskId,
    proposal,
    serverRun?.id,
  ]);

  const retryFailed = useCallback(() => {
    if (!access.canUse || access.isLoading) return;
    if (latestRun) {
      setRepo(latestRun.repoFullName);
      setProvider(latestRun.provider);
      if (latestRun.branch) {
        setBranch(latestRun.branch);
        branchRepoRef.current = latestRun.repoFullName;
      }
    }
    if (options.taskId) {
      queryClient.setQueryData(
        implementationKeys.list(options.taskId),
        (previous) =>
          previous
            ? { ...previous, pendingProposal: null }
            : previous
      );
      queryClient.setQueryData(
        implementationKeys.optimistic(options.taskId),
        null
      );
    }
    setError(null);
    setPhase("confirming");
  }, [access.canUse, access.isLoading, latestRun, options.taskId, queryClient]);

  return {
    canUse: access.canUse,
    accessReady: !access.isLoading,
    isResolving,
    hasPendingApproval,
    phase,
    title,
    consequence,
    repo,
    setRepo,
    repoOptions,
    branch,
    setBranch,
    branchOptions,
    branchesLoading: Boolean(repo && isRepoFullName(repo)) && branchesQuery.isLoading,
    branchesError: branchesQuery.error
      ? cleanIpcErrorMessage(branchesQuery.error)
      : null,
    retryBranches: () => {
      void branchesQuery.refetch();
    },
    provider,
    setProvider,
    providerOptions,
    missing,
    error,
    latestRun,
    showRunRow,
    canOfferImplementAgain,
    toolbarHidden,
    fieldsLocked: phase === "approving",
    busy: createMutation.isPending || approveMutation.isPending,
    primaryLabel: phase === "approving" ? "Approve" : "Implement",
    openStrip,
    cancelStrip,
    confirm: phase === "approving" ? approve : implement,
    retryFailed,
  };
}

export type ImplementationPanel = ReturnType<typeof useImplementationPanel>;
