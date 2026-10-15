import { t } from "@renderer/lib/i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  CODING_AGENT_PROVIDERS,
  type CodingAgentProvider,
  type ImplementationProposal,
  type ImplementationRun,
} from "@shared/types";
import {
  codingAgentStatusCheckFailed,
  useCodingAgentStatuses,
} from "@renderer/features/integrations/hooks/use-coding-agent-queries";
import { useGithubMcpStatus } from "@renderer/features/integrations/hooks/use-mcp-provider-queries";
import {
  canCancelImplementation,
  codingAgentLabel,
  implementationStatusLabel,
  isFollowUpProposal,
  isProposalAlreadyLaunchedError,
  isProposalNoLongerPendingError,
  isTerminalImplementationStatus,
  joinPreflightErrors,
  readableProposalError,
  resolveImplementationBranch,
} from "@shared/lib/implementation";
import { cleanIpcErrorMessage } from "@renderer/lib/ipc-error";
import type { ConfirmStripMissing } from "../components/confirm-strip";
import { useCanUseCodingAgent } from "./use-coding-agent-access";
import {
  canFollowUpImplementation,
  canReviewImplementationStatus,
  implementationKeys,
  isActiveImplementationStatus,
  isRepoFullName,
  latestImplementationRun,
  branchOptionsFromList,
  repoOptionsFromList,
  resolveLatestImplementationRun,
  useApproveImplementationProposal,
  useCancelImplementation,
  useCreateImplementation,
  useGithubBranches,
  useGithubRepos,
  useImplementationList,
  useImplementationReview,
  useImplementationSuggest,
  useOptimisticImplementation,
  useRejectImplementationProposal,
  useSubmitImplementationReview,
} from "./use-implementation-queries";

/** An error this fresh belongs to the action that just ran, not to a stale status. */
const ERROR_SURVIVES_STATUS_CHANGE_MS = 10_000;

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
    agentUrl: null,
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
  const autoOpenedSessionRef = useRef(false);
  const errorSetAtRef = useRef(0);
  taskIdRef.current = options.taskId;

  const access = useCanUseCodingAgent();
  const githubStatus = useGithubMcpStatus();
  const agentStatuses = useCodingAgentStatuses();
  const githubConnected = githubStatus.data?.connected === true;
  const agentConnected = (agent: CodingAgentProvider) =>
    agentStatuses[agent].data?.connected === true;
  const agentReady = (agent: CodingAgentProvider) =>
    access.canUse[agent] && agentConnected(agent);
  const readyProviders = CODING_AGENT_PROVIDERS.filter(agentReady);

  const reposQuery = useGithubRepos(
    options.enabled && githubConnected && access.canUseAny
  );
  const listQuery = useImplementationList(options.taskId, options.enabled);
  const suggestQuery = useImplementationSuggest(
    options.taskId,
    options.suggestedRepo,
    options.enabled && Boolean(options.taskId)
  );
  const optimisticQuery = useOptimisticImplementation(options.taskId);
  const createMutation = useCreateImplementation();
  const approveMutation = useApproveImplementationProposal();
  const rejectMutation = useRejectImplementationProposal();
  const cancelMutation = useCancelImplementation();
  const reviewMutation = useSubmitImplementationReview();

  const serverRun = latestImplementationRun(listQuery.data?.items);
  const latestRun = resolveLatestImplementationRun(
    serverRun,
    optimisticQuery.data ?? null
  );
  const reviewCandidate = Boolean(
    access.canUseAny &&
    latestRun &&
    !latestRun.id.startsWith("pending:") &&
    canReviewImplementationStatus(latestRun.status)
  );
  const reviewQuery = useImplementationReview(
    reviewCandidate && latestRun ? latestRun.id : null,
    options.enabled && reviewCandidate
  );
  // Requesting changes doesn't need GitHub review data; accepting does.
  const canRequestChanges = reviewCandidate;
  const canAccept = Boolean(reviewCandidate && reviewQuery.data?.available);
  const reviewError =
    reviewCandidate && reviewQuery.error
      ? cleanIpcErrorMessage(reviewQuery.error)
      : null;
  const acceptUnavailableReason =
    reviewCandidate && reviewQuery.data?.available === false
      ? (reviewQuery.data.unavailableReason ??
        t("Can't accept yet: GitHub review data is unavailable."))
      : null;
  // Hidden optimistically while a dismiss (reject) is in flight, and kept
  // hidden when it turned out to be stale.
  const [dismissedProposalId, setDismissedProposalId] = useState<string | null>(
    null
  );
  const serverProposal = listQuery.data?.pendingProposal ?? null;
  const proposal =
    serverProposal && serverProposal.proposalId !== dismissedProposalId
      ? serverProposal
      : null;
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

  const suggestedRepo =
    options.suggestedRepo?.trim() ||
    suggestQuery.data?.repoFullName?.trim() ||
    "";
  const defaultRepo = isRepoFullName(suggestedRepo) ? suggestedRepo : null;
  const suggestedBranch =
    options.suggestedBranch?.trim() ||
    suggestQuery.data?.baseBranch?.trim() ||
    undefined;
  const suggestedProvider =
    options.suggestedProvider ?? suggestQuery.data?.preferredProvider ?? null;

  // Suggested agent first, then the org default, then the first ready one.
  const defaultProvider: CodingAgentProvider | null =
    (suggestedProvider && readyProviders.includes(suggestedProvider)
      ? suggestedProvider
      : null) ??
    readyProviders.find(
      (candidate) => agentStatuses[candidate].data?.isDefault
    ) ??
    readyProviders[0] ??
    null;

  const [phase, setPhase] = useState<ImplementationPanelPhase>(
    options.initiallyOpen ? "confirming" : "idle"
  );
  const [repo, setRepo] = useState<string | null>(defaultRepo);
  const [branch, setBranch] = useState(suggestedBranch ?? "");
  const [provider, setProvider] = useState<CodingAgentProvider | null>(
    defaultProvider
  );
  const [error, setErrorState] = useState<string | null>(null);
  const setError = useCallback((value: string | null) => {
    errorSetAtRef.current = value ? Date.now() : 0;
    setErrorState(value);
  }, []);
  const [followUpRunId, setFollowUpRunId] = useState<string | null>(null);
  const [followUpPrompt, setFollowUpPrompt] = useState("");
  // The proposal DTO doesn't say it's a follow-up; remember the ones we made.
  const [followUpProposalId, setFollowUpProposalId] = useState<string | null>(
    null
  );
  const [preflightBusy, setPreflightBusy] = useState(false);
  const branchRepoRef = useRef<string | null>(defaultRepo);
  const branchesQuery = useGithubBranches(
    repo,
    options.enabled && githubConnected && access.canUseAny
  );

  useEffect(() => {
    setDismissedProposalId(null);
    autoOpenedSessionRef.current = false;
    setPhase(options.initiallyOpen ? "confirming" : "idle");
    setError(null);
    setFollowUpRunId(null);
    setFollowUpPrompt("");
    setFollowUpProposalId(null);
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
    if (autoOpenedSessionRef.current) return;
    if (!options.initiallyOpen || !latestRun || followUpRunId) return;
    autoOpenedSessionRef.current = true;
    // A finished run is history; the chat card asked to implement, so keep
    // the launch strip (with a "Last run" line) instead of a dead end.
    if (isTerminalImplementationStatus(latestRun.status)) return;
    setPhase("run");
  }, [followUpRunId, latestRun, options.initiallyOpen]);

  // An error from an earlier action is stale once the run moves on.
  const runStatusKey = latestRun ? `${latestRun.id}:${latestRun.status}` : "";
  const previousRunStatusKeyRef = useRef(runStatusKey);
  useEffect(() => {
    if (previousRunStatusKeyRef.current === runStatusKey) return;
    previousRunStatusKeyRef.current = runStatusKey;
    if (Date.now() - errorSetAtRef.current < ERROR_SURVIVES_STATUS_CHANGE_MS) {
      return;
    }
    setErrorState(null);
  }, [runStatusKey]);

  useEffect(() => {
    if (!proposal || proposal.taskId !== options.taskId) return;
    if (proposal.autoApproved === true) return;
    if (latestRun && isActiveImplementationStatus(latestRun.status)) return;
    setRepo(proposal.repoFullName);
    setProvider(proposal.provider);
    setBranch(proposal.branch);
    branchRepoRef.current = proposal.repoFullName;
    setPhase("approving");
  }, [latestRun, options.taskId, proposal]);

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

  // Until each status answers, "not connected" would flash the connect
  // prompt.
  const connectionsReady =
    !githubStatus.isLoading &&
    CODING_AGENT_PROVIDERS.every(
      (candidate) => !agentStatuses[candidate].isLoading
    );
  const reposReady = !githubConnected || !reposQuery.isLoading;
  // Until runs load, an active run may exist; offering the strip then would
  // start a duplicate.
  const runsReady = !options.enabled || !listQuery.isLoading;
  const isResolving =
    access.isLoading || !connectionsReady || !reposReady || !runsReady;
  const codingAgentCheckFailed = CODING_AGENT_PROVIDERS.some(
    (candidate) =>
      access.canUse[candidate] &&
      codingAgentStatusCheckFailed(agentStatuses[candidate])
  );
  const anyAgentReady = readyProviders.length > 0;
  // The user named an agent (e.g. "have Devin do it") that can't run here.
  // The strip falls back to a ready agent, so it must say so rather than
  // quietly running a different one.
  const requestedProvider = options.suggestedProvider ?? null;
  const requestedProviderUnavailable =
    requestedProvider && connectionsReady && !agentReady(requestedProvider)
      ? {
          provider: requestedProvider,
          reason: access.canUse[requestedProvider]
            ? ("not_connected" as const)
            : ("no_access" as const),
        }
      : null;

  // Main throws when the GitHub check fails (403 aside); that isn't
  // "not connected", so offer a retry instead of "Connect GitHub".
  const githubCheckFailed =
    githubStatus.isError && githubStatus.data === undefined;

  const missing = useMemo<ConfirmStripMissing>(() => {
    if (isResolving) return null;
    if (githubCheckFailed) return "github_unchecked";
    if (!githubConnected) return "github";
    if (!anyAgentReady) {
      return codingAgentCheckFailed ? "coding_agent_unchecked" : "coding_agent";
    }
    if (listedRepos.length === 0) return "repos";
    return null;
  }, [
    anyAgentReady,
    codingAgentCheckFailed,
    githubCheckFailed,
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

  const providerOptions = CODING_AGENT_PROVIDERS.filter(
    (candidate) => access.canUse[candidate]
  ).map((candidate) => ({
    value: candidate,
    label: codingAgentLabel(candidate),
    connected: agentConnected(candidate),
  }));

  const isFollowUp = Boolean(followUpRunId);
  const proposalIsFollowUp = Boolean(
    proposal &&
    (proposal.proposalId === followUpProposalId ||
      isFollowUpProposal(proposal, serverRun))
  );
  const showsFollowUp = phase === "approving" ? proposalIsFollowUp : isFollowUp;
  const title = showsFollowUp
    ? options.taskKey
      ? t("Follow up on {key}", { key: options.taskKey })
      : t("Follow up on this task")
    : options.taskKey
      ? t("Implement {key}", { key: options.taskKey })
      : t("Implement this task");

  const consequence = showsFollowUp
    ? t("This will update the existing pull request.")
    : phase === "approving" && repo && provider
      ? t("{action} on {repo} with {agent}.", {
          action: title,
          repo,
          agent: codingAgentLabel(provider),
        })
      : undefined;

  const lastRunNote =
    phase === "confirming" &&
    !isFollowUp &&
    latestRun &&
    !latestRun.id.startsWith("pending:") &&
    isTerminalImplementationStatus(latestRun.status)
      ? t("Last run: {status}", {
          status: implementationStatusLabel(latestRun.status),
        })
      : null;

  const showRunRow =
    Boolean(latestRun) && phase !== "confirming" && phase !== "approving";

  const canOfferImplementAgain =
    !latestRun ||
    latestRun.status === "failed" ||
    latestRun.status === "cancelled";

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

  const prefillFromRun = useCallback((run: ImplementationRun) => {
    setRepo(run.repoFullName);
    setProvider(run.provider);
    if (run.branch) {
      setBranch(run.branch);
      branchRepoRef.current = run.repoFullName;
    }
  }, []);

  const openStrip = useCallback(() => {
    setFollowUpRunId(null);
    setFollowUpPrompt("");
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
      prefillFromRun(latestRun);
    }
    setPhase("confirming");
  }, [hasPendingApproval, latestRun, prefillFromRun, proposal, setError]);

  const followUpOnPr = useCallback(() => {
    if (!latestRun?.prUrl) return;
    setFollowUpRunId(latestRun.id);
    setFollowUpPrompt("");
    prefillFromRun(latestRun);
    setError(null);
    setPhase("confirming");
  }, [latestRun, prefillFromRun, setError]);

  const cancelStrip = useCallback(() => {
    setFollowUpRunId(null);
    setFollowUpPrompt("");
    setError(null);
    setPhase(latestRun ? "run" : "idle");
    const dismissed =
      phase === "approving" && proposal?.proposalId ? proposal : null;
    if (!dismissed) return;

    // Hide it now; the gateway rejects it so it doesn't come back on the
    // next refetch or launch from somewhere else.
    const dismissedFor = options.taskId;
    setDismissedProposalId(dismissed.proposalId);
    rejectMutation
      .mutateAsync({ proposalId: dismissed.proposalId, taskId: dismissedFor })
      .catch((cause: unknown) => {
        if (taskIdRef.current !== dismissedFor) return;
        const message = cleanIpcErrorMessage(cause);
        // Already decided elsewhere: the refetch shows where it ended up.
        if (isProposalNoLongerPendingError(message)) return;
        setDismissedProposalId((current) =>
          current === dismissed.proposalId ? null : current
        );
        setError(t("Couldn't dismiss this request. {message}", { message }));
      });
  }, [latestRun, options.taskId, phase, proposal, rejectMutation, setError]);

  const implement = useCallback(async () => {
    if (!access.canUseAny || access.isLoading) return;
    if (!provider || !repo) return;
    if (!isRepoFullName(repo)) {
      setError(t("Use owner/name."));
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
    // A follow-up runs on the original run's branch; the gateway picks it.
    if (!resolvedBranch && !followUpRunId) {
      setError(t("Choose a branch."));
      return;
    }
    const launchedFor = options.taskId;
    const previousRunId = serverRun?.id ?? null;
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setError(null);
    setPreflightBusy(true);
    try {
      // Preflight checks a new launch's branch against GitHub's list. A
      // follow-up reuses the run's branch (possibly 'HEAD'), so skip it.
      if (!followUpRunId && resolvedBranch) {
        let preflightOk = true;
        try {
          const preflight = await window.collabute.implementations.preflight({
            provider,
            repo,
            branch: resolvedBranch,
          });
          if (!preflight.ok) {
            preflightOk = false;
            setError(joinPreflightErrors(preflight.errors));
          }
        } catch (cause) {
          preflightOk = false;
          setError(cleanIpcErrorMessage(cause));
        }
        if (!preflightOk) return;
      }

      const instructions = followUpPrompt.trim();
      const created = await createMutation.mutateAsync({
        taskId: launchedFor,
        provider,
        repo,
        ...(resolvedBranch ? { branch: resolvedBranch } : {}),
        ...(followUpRunId
          ? {
              followUp: true,
              runId: followUpRunId,
              ...(instructions ? { prompt: instructions } : {}),
            }
          : {}),
      });
      if (taskIdRef.current !== launchedFor) return;
      if (followUpRunId) setFollowUpProposalId(created.proposalId);
      setFollowUpRunId(null);
      setFollowUpPrompt("");
      // A new proposal replaces any older one the user had dismissed.
      setDismissedProposalId(null);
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
          ? t("Choose a branch.")
          : message
      );
    } finally {
      inFlightRef.current = false;
      setPreflightBusy(false);
    }
  }, [
    access.canUseAny,
    access.isLoading,
    beginLaunch,
    branch,
    createMutation,
    followUpPrompt,
    followUpRunId,
    hasPendingApproval,
    latestRun?.branch,
    options.taskId,
    proposal,
    suggestedBranch,
    provider,
    repo,
    repoDefaultBranch,
    serverRun?.id,
    setError,
  ]);

  const approve = useCallback(async () => {
    if (!access.canUseAny || access.isLoading) return;
    if (!proposal?.proposalId || proposal.autoApproved === true) {
      setError(t("Nothing to approve."));
      return;
    }
    if (proposal.taskId !== options.taskId) {
      setError(t("This confirmation is for a different task."));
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
      const message = cleanIpcErrorMessage(cause);
      if (isProposalNoLongerPendingError(message)) {
        // Approving again can't work; drop it and let the refetched list
        // show what happened instead.
        setDismissedProposalId(proposal.proposalId);
        setPhase(
          serverRun || isProposalAlreadyLaunchedError(message) ? "run" : "idle"
        );
      }
      setError(readableProposalError(message));
    } finally {
      inFlightRef.current = false;
    }
  }, [
    access.canUseAny,
    access.isLoading,
    approveMutation,
    beginLaunch,
    options.taskId,
    proposal,
    serverRun,
    setError,
  ]);

  const cancelRun = useCallback(async () => {
    if (!access.canUseAny || access.isLoading) return;
    if (!latestRun || !canCancelImplementation(latestRun)) return;
    const launchedFor = options.taskId;
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setError(null);
    try {
      await cancelMutation.mutateAsync({
        runId: latestRun.id,
        taskId: launchedFor,
      });
    } catch (cause) {
      if (taskIdRef.current !== launchedFor) return;
      // The gateway's message already says why (finished, not started yet,
      // Cursor disconnected); the mutation refetches the run either way.
      setError(cleanIpcErrorMessage(cause));
    } finally {
      inFlightRef.current = false;
    }
  }, [
    access.canUseAny,
    access.isLoading,
    cancelMutation,
    latestRun,
    options.taskId,
    setError,
  ]);

  const acceptReview = useCallback(async () => {
    if (!access.canUseAny || access.isLoading) return;
    if (!latestRun || latestRun.id.startsWith("pending:")) return;
    if (!canReviewImplementationStatus(latestRun.status)) return;
    const launchedFor = options.taskId;
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setError(null);
    try {
      await reviewMutation.mutateAsync({
        runId: latestRun.id,
        taskId: launchedFor,
        action: "accept",
      });
    } catch (cause) {
      if (taskIdRef.current !== launchedFor) return;
      setError(cleanIpcErrorMessage(cause));
    } finally {
      inFlightRef.current = false;
    }
  }, [
    access.canUseAny,
    access.isLoading,
    latestRun,
    options.taskId,
    reviewMutation,
    setError,
  ]);

  /** Resolves true once the gateway took the request, so the note can go. */
  const requestChanges = useCallback(
    async (note?: string): Promise<boolean> => {
      if (!access.canUseAny || access.isLoading) return false;
      if (!latestRun || latestRun.id.startsWith("pending:")) return false;
      if (!canReviewImplementationStatus(latestRun.status)) return false;
      const launchedFor = options.taskId;
      if (inFlightRef.current) return false;
      inFlightRef.current = true;
      setError(null);
      try {
        const trimmedNote = note?.trim();
        const result = await reviewMutation.mutateAsync({
          runId: latestRun.id,
          taskId: launchedFor,
          action: "request_changes",
          ...(trimmedNote ? { note: trimmedNote } : {}),
        });
        if (taskIdRef.current === launchedFor && result.proposal) {
          setFollowUpProposalId(result.proposal.proposalId);
          setDismissedProposalId(null);
        }
        return true;
      } catch (cause) {
        if (taskIdRef.current !== launchedFor) return false;
        setError(cleanIpcErrorMessage(cause));
        return false;
      } finally {
        inFlightRef.current = false;
      }
    },
    [
      access.canUseAny,
      access.isLoading,
      latestRun,
      options.taskId,
      reviewMutation,
      setError,
    ]
  );

  const retryFailed = useCallback(() => {
    if (!access.canUseAny || access.isLoading) return;
    setFollowUpRunId(null);
    setFollowUpPrompt("");
    if (latestRun) {
      prefillFromRun(latestRun);
    }
    // Clearing the cached proposal alone isn't enough: the next refetch
    // would bring it back and Implement would jump to approving it. The
    // launch replaces it on the gateway anyway.
    if (proposal) {
      setDismissedProposalId(proposal.proposalId);
    }
    if (options.taskId) {
      queryClient.setQueryData(
        implementationKeys.optimistic(options.taskId),
        null
      );
    }
    setError(null);
    setPhase("confirming");
  }, [
    access.canUseAny,
    access.isLoading,
    latestRun,
    options.taskId,
    prefillFromRun,
    proposal,
    queryClient,
    setError,
  ]);

  return {
    canUse: access.canUseAny,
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
    branchesLoading:
      Boolean(repo && isRepoFullName(repo)) && branchesQuery.isLoading,
    branchesError: branchesQuery.error
      ? cleanIpcErrorMessage(branchesQuery.error)
      : null,
    retryBranches: () => {
      void branchesQuery.refetch();
    },
    retryConnections: () => {
      if (githubCheckFailed) {
        void githubStatus.refetch();
      }
      for (const candidate of CODING_AGENT_PROVIDERS) {
        if (codingAgentStatusCheckFailed(agentStatuses[candidate])) {
          void agentStatuses[candidate].refetch();
        }
      }
    },
    provider,
    setProvider,
    providerOptions,
    requestedProviderUnavailable:
      requestedProviderUnavailable &&
      provider !== requestedProviderUnavailable.provider
        ? requestedProviderUnavailable
        : null,
    missing,
    error,
    latestRun,
    lastRunNote,
    fixedContext: showsFollowUp,
    proposalNote: phase === "approving" ? (proposal?.note ?? null) : null,
    followUpPrompt,
    setFollowUpPrompt:
      phase === "confirming" && isFollowUp ? setFollowUpPrompt : undefined,
    agentUrl: latestRun?.agentUrl ?? null,
    review: reviewQuery.data ?? null,
    reviewError,
    acceptUnavailableReason,
    showRunRow,
    canOfferImplementAgain,
    canCancel:
      access.canUseAny && latestRun != null && canCancelImplementation(latestRun),
    canFollowUp: Boolean(
      latestRun && canFollowUpImplementation(latestRun) && access.canUseAny
    ),
    canAccept,
    canRequestChanges,
    toolbarHidden,
    fieldsLocked: phase === "approving",
    busy:
      createMutation.isPending ||
      approveMutation.isPending ||
      rejectMutation.isPending ||
      preflightBusy,
    busyCancel: cancelMutation.isPending,
    busyReview: reviewMutation.isPending,
    primaryLabel:
      phase === "approving"
        ? t("Approve")
        : isFollowUp
          ? t("Follow up")
          : t("Implement"),
    openStrip,
    followUpOnPr,
    cancelStrip,
    cancelRun,
    acceptReview,
    requestChanges,
    confirm: phase === "approving" ? approve : implement,
    retryFailed,
  };
}

export type ImplementationPanel = ReturnType<typeof useImplementationPanel>;
