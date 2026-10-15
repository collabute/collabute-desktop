import {
  CODING_AGENT_PROVIDERS,
  IMPLEMENTATION_REVIEW_ACTIONS,
  IMPLEMENTATION_RUN_STATUSES,
  type CodingAgentConnectionStatus,
  type CodingAgentProvider,
  type CreateImplementationInput,
  type GithubBranchSummary,
  type GithubRepoSummary,
  type ImplementationListResult,
  type ImplementationPreflightInput,
  type ImplementationPreflightResult,
  type ImplementationProposal,
  type ImplementationReview,
  type ImplementationReviewCi,
  type ImplementationReviewInput,
  type ImplementationReviewResult,
  type ImplementationRun,
  type ImplementationRunStatus,
  type ImplementationSuggestResult,
} from "../types";
import { tShared } from "../i18n/runtime";

export const ACTIVE_IMPLEMENTATION_STATUSES = [
  "queued",
  "running",
  "awaiting_pr",
] as const;

export const TERMINAL_IMPLEMENTATION_STATUSES = [
  "delivered",
  "failed",
  "cancelled",
] as const;

export const REVIEWABLE_IMPLEMENTATION_STATUSES = [
  "pr_ready",
  "in_review",
  "changes_requested",
] as const;

export const FOLLOW_UP_IMPLEMENTATION_STATUSES = [
  "pr_ready",
  "in_review",
  "changes_requested",
] as const;

const FAILING_CI_CONCLUSIONS = new Set([
  "failure",
  "cancelled",
  "timed_out",
  "action_required",
  "startup_failure",
]);

export const REPO_FULL_NAME_PATTERN = /^[^/\s]+\/[^/\s]+$/;

export function isRepoFullName(value: string): boolean {
  return REPO_FULL_NAME_PATTERN.test(value.trim());
}

export function isCodingAgentProvider(
  value: unknown
): value is CodingAgentProvider {
  return (
    typeof value === "string" &&
    (CODING_AGENT_PROVIDERS as readonly string[]).includes(value)
  );
}

/** First non-empty branch. Never invents `main`. */
export function resolveImplementationBranch(input: {
  requested?: string | null;
  suggested?: string | null;
  repoDefault?: string | null;
  lastRun?: string | null;
}): string | null {
  for (const value of [
    input.requested,
    input.suggested,
    input.repoDefault,
    input.lastRun,
  ]) {
    const trimmed = value?.trim();
    if (trimmed) return trimmed;
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asTrimmedString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

function isImplementationRunStatus(
  value: unknown
): value is ImplementationRunStatus {
  return (
    typeof value === "string" &&
    (IMPLEMENTATION_RUN_STATUSES as readonly string[]).includes(value)
  );
}

function includesStatus(statuses: readonly string[], status: string): boolean {
  return statuses.includes(status);
}

export function isActiveImplementationStatus(
  status: ImplementationRunStatus
): boolean {
  return includesStatus(ACTIVE_IMPLEMENTATION_STATUSES, status);
}

export function isTerminalImplementationStatus(
  status: ImplementationRunStatus
): boolean {
  return includesStatus(TERMINAL_IMPLEMENTATION_STATUSES, status);
}

export function canReviewImplementationStatus(
  status: ImplementationRunStatus
): boolean {
  return includesStatus(REVIEWABLE_IMPLEMENTATION_STATUSES, status);
}

export function canFollowUpImplementationStatus(
  status: ImplementationRunStatus
): boolean {
  return includesStatus(FOLLOW_UP_IMPLEMENTATION_STATUSES, status);
}

export function canFollowUpImplementation(run: {
  prUrl?: string | null;
  status: ImplementationRunStatus;
}): boolean {
  return Boolean(run.prUrl && canFollowUpImplementationStatus(run.status));
}

const CODING_AGENT_LABELS: Record<CodingAgentProvider, string> = {
  cursor: "Cursor",
  tembo: "Tembo",
  devin: "Devin",
};

export function codingAgentLabel(provider: CodingAgentProvider): string {
  return CODING_AGENT_LABELS[provider] ?? provider;
}

/** Builds a value per coding agent, keyed by provider. */
export function mapCodingAgentProviders<T>(
  pick: (provider: CodingAgentProvider) => T
): Record<CodingAgentProvider, T> {
  return Object.fromEntries(
    CODING_AGENT_PROVIDERS.map((provider) => [provider, pick(provider)])
  ) as Record<CodingAgentProvider, T>;
}

/** Where each vendor issues API keys, and what it needs before it can open PRs. */
export const CODING_AGENT_SETUP: Record<
  CodingAgentProvider,
  {
    /** App icon in `public/`, with its own background. */
    logoSrc: string;
    keyUrl: string;
    keySteps: string;
    requirement: string;
    accessUrl: string;
  }
> = {
  cursor: {
    logoSrc: "/mcp-agents/cursor.png",
    keyUrl: "https://cursor.com/dashboard/api",
    accessUrl: "https://cursor.com/dashboard/cloud-agents",
    get keySteps() {
      return tShared("Cursor dashboard → API Keys → create a key.");
    },
    get requirement() {
      return tShared(
        "Cursor opens the PR through its own GitHub app, so that app needs access to the repository."
      );
    },
  },
  tembo: {
    logoSrc: "/tembo-logo.png",
    keyUrl: "https://app.tembo.io",
    accessUrl: "https://app.tembo.io",
    get keySteps() {
      return tShared("Tembo dashboard → Settings → API Keys → create a key.");
    },
    get requirement() {
      return tShared(
        "Tembo only works on repositories you've enabled in Tembo."
      );
    },
  },
  devin: {
    logoSrc: "/devin-logo.png",
    keyUrl: "https://app.devin.ai/settings",
    accessUrl: "https://app.devin.ai/settings/connections/github",
    get keySteps() {
      return tShared(
        "Devin → Settings → Devin API → Service users → add one with the Member role, then copy its key (shown once)."
      );
    },
    get requirement() {
      return tShared(
        "Needs a Devin Teams or Enterprise plan, and Devin's GitHub connection must include the repository."
      );
    },
  },
};

const IMPLEMENTATION_STATUS_LABELS: Record<ImplementationRunStatus, string> = {
  queued: "Queued",
  running: "Running",
  awaiting_pr: "Opening pull request",
  pr_ready: "Pull request opened",
  in_review: "Ready for your review",
  changes_requested: "Changes requested",
  delivered: "Accepted",
  failed: "Failed",
  cancelled: "Stopped",
};

export function implementationStatusLabel(
  status: ImplementationRunStatus
): string {
  return tShared(IMPLEMENTATION_STATUS_LABELS[status]);
}

/**
 * Only a run whose agent is still working can be stopped. Once the agent has
 * finished (awaiting_pr) there is nothing left on the vendor side to cancel.
 */
export function canCancelImplementation(run: {
  id: string;
  status: ImplementationRunStatus;
  externalRunId: string | null;
}): boolean {
  return (
    !run.id.startsWith("pending:") &&
    Boolean(run.externalRunId) &&
    (run.status === "queued" || run.status === "running")
  );
}

function parseTimestamp(value: string): number | null {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Past these, a step is slower than a typical run and the user should know. */
const SLOW_AFTER_MS: Partial<Record<ImplementationRunStatus, number>> = {
  queued: 3 * 60_000,
  running: 25 * 60_000,
  awaiting_pr: 5 * 60_000,
};

export function isImplementationSlow(
  run: Pick<ImplementationRun, "status" | "createdAt" | "updatedAt">,
  now: number
): boolean {
  const threshold = SLOW_AFTER_MS[run.status];
  // updatedAt moves when the status changes, so it times the current step.
  const since = parseTimestamp(run.updatedAt) ?? parseTimestamp(run.createdAt);
  return threshold !== undefined && since !== null && now - since >= threshold;
}

export function implementationSlowMessage(
  run: Pick<ImplementationRun, "provider" | "status">
): string {
  const agent = codingAgentLabel(run.provider);
  if (run.status === "awaiting_pr") {
    return tShared(
      "{agent} finished but hasn't opened the pull request yet. If none appears, this run is marked failed with the agent's explanation.",
      { agent }
    );
  }
  if (run.status === "queued") {
    return tShared("{agent} hasn't picked this up yet.", { agent });
  }
  return tShared(
    "This is taking longer than usual. Larger tasks can run for a while."
  );
}

export function formatImplementationElapsed(ms: number): string | null {
  const minutes = Math.floor(Math.max(0, ms) / 60_000);
  if (minutes < 1) return null;
  if (minutes < 60) return tShared("{minutes} min", { minutes });
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest
    ? tShared("{hours} h {minutes} min", { hours, minutes: rest })
    : tShared("{hours} h", { hours });
}

export function implementationElapsedLabel(
  run: Pick<ImplementationRun, "createdAt">,
  now: number
): string | null {
  const started = parseTimestamp(run.createdAt);
  if (started === null) return null;
  const elapsed = formatImplementationElapsed(now - started);
  return elapsed
    ? tShared("Started {elapsed} ago", { elapsed })
    : tShared("Started just now");
}

/**
 * Poll quickly while a run is starting, then back off: coding agents take
 * minutes, and the row may stay open for hours.
 */
export function implementationPollDelay(
  run: Pick<ImplementationRun, "id" | "createdAt">,
  now: number
): number {
  const started = parseTimestamp(run.createdAt) ?? now;
  const age = now - started;
  if (age < 2 * 60_000) {
    // An optimistic run is waiting for the server to create the real one.
    return run.id.startsWith("pending:") ? 2_500 : 4_000;
  }
  if (age < 15 * 60_000) return 10_000;
  return 30_000;
}

/** A GitHub review can move a run under review at any time, so keep an eye on it. */
export const IMPLEMENTATION_REVIEW_POLL_MS = 60_000;

export function implementationListPollInterval(
  run: Pick<ImplementationRun, "id" | "status" | "createdAt"> | null,
  now: number
): number | false {
  if (!run) return false;
  if (
    run.id.startsWith("pending:") ||
    isActiveImplementationStatus(run.status)
  ) {
    return implementationPollDelay(run, now);
  }
  if (canReviewImplementationStatus(run.status)) {
    return IMPLEMENTATION_REVIEW_POLL_MS;
  }
  return false;
}

export type ImplementationFailureAction = "integrations" | "agent" | "retry";

export type ImplementationFailureHint = {
  message: string;
  action: ImplementationFailureAction;
};

/** Turns the common vendor failures into a next step the user can take. */
export function implementationFailureHint(
  run: Pick<ImplementationRun, "provider" | "status" | "error">
): ImplementationFailureHint | null {
  if (run.status !== "failed" || !run.error) return null;
  const error = run.error.toLowerCase();
  const agent = codingAgentLabel(run.provider);
  if (
    error.includes("does not have access to repository") ||
    error.includes("scm integration")
  ) {
    return {
      message: tShared(
        "{agent}'s GitHub app can't reach this repository. Grant it access in {agent}, then try again.",
        { agent }
      ),
      action: "agent",
    };
  }
  if (error.includes("tembo does not have access")) {
    return {
      message: tShared("Enable this repository in Tembo, then try again."),
      action: "agent",
    };
  }
  if (error.includes("devin does not have access")) {
    return {
      message: tShared(
        "Add this repository to Devin's GitHub connection, then try again."
      ),
      action: "agent",
    };
  }
  // Checked before "expired": a Devin stop can read "contract expired".
  if (error.includes("devin stopped")) {
    return {
      message: tShared(
        "Check your Devin plan, credits, and usage limits, then try again."
      ),
      action: "retry",
    };
  }
  if (error.includes("devin session failed")) {
    return {
      message: tShared(
        "Open the session in Devin to see what went wrong, then try again."
      ),
      action: "retry",
    };
  }
  if (error.includes("isn't tied to an organization")) {
    return {
      message: tShared(
        "Use a Devin service-user key from your organization's settings. Replace it in Settings."
      ),
      action: "integrations",
    };
  }
  if (
    error.includes("rejected this api key") ||
    error.includes("invalid user api key") ||
    error.includes("no cursor connection") ||
    error.includes("no tembo connection") ||
    error.includes("no devin connection")
  ) {
    return {
      message: tShared(
        "The {agent} API key no longer works. Replace it in Settings.",
        {
          agent,
        }
      ),
      action: "integrations",
    };
  }
  if (error.includes("without opening a pull request")) {
    return {
      message: tShared(
        "Add more detail to the task (what to change and where), then try again."
      ),
      action: "retry",
    };
  }
  if (error.includes("expired")) {
    return {
      message: tShared(
        "The agent ran out of time. Try again, ideally with a smaller task."
      ),
      action: "retry",
    };
  }
  return null;
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function parseImplementationReviewCi(
  value: unknown
): ImplementationReviewCi | null {
  if (!isRecord(value)) return null;
  const name = asTrimmedString(value.name);
  if (!name) return null;
  const conclusion =
    typeof value.conclusion === "string" && value.conclusion.trim()
      ? value.conclusion.trim()
      : null;
  return { name, conclusion };
}

function isImplementationReviewAction(
  value: unknown
): value is ImplementationReviewInput["action"] {
  return (
    typeof value === "string" &&
    (IMPLEMENTATION_REVIEW_ACTIONS as readonly string[]).includes(value)
  );
}

export const IMPLEMENTATION_PROMPT_MAX_LENGTH = 4000;

export function assertCreateImplementationInput(
  input: unknown
): CreateImplementationInput {
  if (!isRecord(input)) {
    throw new Error("Invalid implementation request");
  }

  const taskId = asTrimmedString(input.taskId);
  const repo = asTrimmedString(input.repo);
  if (!taskId) {
    throw new Error("taskId is required");
  }
  if (!repo || !isRepoFullName(repo)) {
    throw new Error(tShared("Use owner/name."));
  }

  if (!isCodingAgentProvider(input.provider)) {
    throw new Error(tShared("Choose a coding agent."));
  }

  const branch = asTrimmedString(input.branch);
  const runId = asTrimmedString(input.runId);
  const followUp =
    typeof input.followUp === "boolean" ? input.followUp : undefined;
  const prompt = asTrimmedString(input.prompt)?.slice(
    0,
    IMPLEMENTATION_PROMPT_MAX_LENGTH
  );

  return {
    taskId,
    repo,
    provider: input.provider,
    ...(branch ? { branch } : {}),
    ...(followUp !== undefined ? { followUp } : {}),
    ...(runId ? { runId } : {}),
    ...(prompt ? { prompt } : {}),
  };
}

export function parseGithubRepoSummaries(data: unknown): GithubRepoSummary[] {
  const items =
    isRecord(data) && Array.isArray(data.items)
      ? data.items
      : Array.isArray(data)
        ? data
        : [];

  const repos: GithubRepoSummary[] = [];
  for (const item of items) {
    if (!isRecord(item)) continue;
    const fullName = asTrimmedString(item.fullName);
    if (!fullName || !isRepoFullName(fullName)) continue;
    const name =
      asTrimmedString(item.name) ?? fullName.slice(fullName.indexOf("/") + 1);
    repos.push({
      id: asTrimmedString(item.id) ?? fullName,
      name,
      fullName,
      private: item.private === true,
      htmlUrl: asTrimmedString(item.htmlUrl) ?? "",
      defaultBranch: asTrimmedString(item.defaultBranch),
      updatedAt: asTrimmedString(item.updatedAt),
    });
  }
  return repos;
}

export function parseGithubBranchSummaries(
  data: unknown
): GithubBranchSummary[] {
  const items =
    isRecord(data) && Array.isArray(data.items)
      ? data.items
      : Array.isArray(data)
        ? data
        : [];

  const branches: GithubBranchSummary[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const name = isRecord(item)
      ? asTrimmedString(item.name)
      : typeof item === "string"
        ? asTrimmedString(item)
        : null;
    if (!name || seen.has(name)) continue;
    seen.add(name);
    branches.push({
      name,
      protected: isRecord(item) && item.protected === true,
    });
  }
  return branches;
}

export function parseImplementationRun(
  value: unknown
): ImplementationRun | null {
  if (!isRecord(value)) return null;
  const id = asTrimmedString(value.id);
  const taskId = asTrimmedString(value.taskId);
  const repoFullName = asTrimmedString(value.repoFullName);
  if (!id || !taskId || !repoFullName || !isRepoFullName(repoFullName)) {
    return null;
  }
  if (!isCodingAgentProvider(value.provider)) return null;
  if (!isImplementationRunStatus(value.status)) return null;

  return {
    id,
    taskId,
    proposalId: asTrimmedString(value.proposalId) ?? "",
    provider: value.provider,
    status: value.status,
    repoFullName,
    branch: asTrimmedString(value.branch),
    prUrl: asTrimmedString(value.prUrl),
    agentUrl: asTrimmedString(value.agentUrl),
    externalRunId: asTrimmedString(value.externalRunId),
    error: asTrimmedString(value.error),
    createdAt: asTrimmedString(value.createdAt) ?? "",
    updatedAt: asTrimmedString(value.updatedAt) ?? "",
  };
}

export function parseImplementationStatusResult(
  data: unknown,
  fallbackId: string,
  fallbackStatus: string
): { id: string; status: string } {
  const parsed = parseImplementationRun(data);
  if (parsed) {
    return { id: parsed.id, status: parsed.status };
  }
  if (isRecord(data) && data.run != null) {
    const nested = parseImplementationRun(data.run);
    if (nested) {
      return { id: nested.id, status: nested.status };
    }
  }
  if (!isRecord(data)) {
    return { id: fallbackId, status: fallbackStatus };
  }
  const id =
    asTrimmedString(data.id) ?? asTrimmedString(data.runId) ?? fallbackId;
  const status =
    typeof data.status === "string" && data.status.trim()
      ? data.status.trim()
      : fallbackStatus;
  return { id, status };
}

export function parseCancelImplementationResult(
  data: unknown,
  fallbackId: string
): { id: string; status: string } {
  return parseImplementationStatusResult(data, fallbackId, "cancelled");
}

export function parseImplementationReview(
  value: unknown
): ImplementationReview | null {
  if (!isRecord(value)) return null;
  const runId = asTrimmedString(value.runId) ?? asTrimmedString(value.id);
  if (!runId) return null;

  const repoFullName = asTrimmedString(value.repoFullName);
  const ci = Array.isArray(value.ci)
    ? value.ci
        .map((item) => parseImplementationReviewCi(item))
        .filter((item): item is ImplementationReviewCi => item !== null)
    : [];

  return {
    runId,
    status: isImplementationRunStatus(value.status) ? value.status : "pr_ready",
    prUrl: asTrimmedString(value.prUrl),
    agentUrl: asTrimmedString(value.agentUrl),
    repoFullName:
      repoFullName && isRepoFullName(repoFullName) ? repoFullName : null,
    branch: asTrimmedString(value.branch),
    available: value.available === true,
    unavailableReason: asTrimmedString(value.unavailableReason),
    title: asTrimmedString(value.title),
    summary: asTrimmedString(value.summary),
    filesChanged: asFiniteNumber(value.filesChanged),
    additions: asFiniteNumber(value.additions),
    deletions: asFiniteNumber(value.deletions),
    ci,
  };
}

export function assertImplementationReviewInput(
  input: unknown
): ImplementationReviewInput {
  if (!isRecord(input)) {
    throw new Error("Invalid review request");
  }
  if (!isImplementationReviewAction(input.action)) {
    throw new Error("Choose accept or request changes.");
  }
  const note = asTrimmedString(input.note);
  return {
    action: input.action,
    ...(note ? { note } : {}),
  };
}

export function parseImplementationReviewResult(
  data: unknown
): ImplementationReviewResult {
  if (!isRecord(data)) {
    throw new Error("Unexpected review response");
  }

  const run = parseImplementationRun(data.run);
  if (!run) {
    throw new Error("Unexpected review response");
  }

  const proposal =
    data.proposal == null
      ? null
      : tryParseImplementationProposal(data.proposal);
  if (data.proposal != null && !proposal) {
    throw new Error("Unexpected review response");
  }

  return { run, proposal };
}

export function formatImplementationReviewMeta(review: {
  filesChanged: number | null;
  additions: number | null;
  deletions: number | null;
  ci: ReadonlyArray<{ conclusion: string | null }>;
}): string | null {
  const parts: string[] = [];
  if (review.filesChanged != null) {
    parts.push(
      `${review.filesChanged} ${review.filesChanged === 1 ? "file" : "files"}`
    );
  }
  if (review.additions != null || review.deletions != null) {
    parts.push(`+${review.additions ?? 0}/−${review.deletions ?? 0}`);
  }

  const conclusions = review.ci
    .map((item) => item.conclusion?.trim().toLowerCase())
    .filter((item): item is string => Boolean(item));
  const ciLabel = conclusions.some((item) => FAILING_CI_CONCLUSIONS.has(item))
    ? tShared("CI failing")
    : conclusions.length > 0
      ? tShared("CI passing")
      : null;

  const head = parts.join(" ");
  if (head && ciLabel) return `${head} · ${ciLabel}`;
  return head || ciLabel;
}

export function parseImplementationRuns(data: unknown): ImplementationRun[] {
  const items = isRecord(data) && Array.isArray(data.items) ? data.items : [];
  return items
    .map((item) => parseImplementationRun(item))
    .filter((run): run is ImplementationRun => run !== null);
}

export function parseImplementationProposal(
  data: unknown
): ImplementationProposal {
  if (!isRecord(data)) {
    throw new Error("Unexpected implementation response");
  }

  const proposalId = asTrimmedString(data.proposalId);
  const taskId = asTrimmedString(data.taskId);
  const repoFullName = asTrimmedString(data.repoFullName);
  if (!proposalId || !taskId) {
    throw new Error("Unexpected implementation response");
  }
  if (!repoFullName || !isRepoFullName(repoFullName)) {
    throw new Error("Unexpected implementation response");
  }
  if (!isCodingAgentProvider(data.provider)) {
    throw new Error("Unexpected implementation response");
  }
  if (data.actionType !== "launch_implementation") {
    throw new Error("Unexpected implementation response");
  }

  const note = asTrimmedString(data.note);
  return {
    proposalId,
    status: asTrimmedString(data.status) ?? "pending",
    autoApproved: data.autoApproved === true,
    actionType: "launch_implementation",
    provider: data.provider,
    repoFullName,
    branch: asTrimmedString(data.branch) ?? "",
    taskId,
    ...(typeof data.followUp === "boolean" ? { followUp: data.followUp } : {}),
    ...(note ? { note } : {}),
  };
}

/**
 * The proposal DTO doesn't say whether it is a follow-up yet. A pending
 * proposal next to a run under review (or with changes requested) can only
 * come from a follow-up or a change request.
 */
export function isFollowUpProposal(
  proposal: Pick<ImplementationProposal, "followUp" | "note">,
  latestRun: Pick<ImplementationRun, "status"> | null
): boolean {
  if (typeof proposal.followUp === "boolean") return proposal.followUp;
  if (proposal.note) return true;
  return (
    latestRun?.status === "changes_requested" ||
    latestRun?.status === "in_review"
  );
}

const PROPOSAL_NOT_PENDING_PATTERN =
  /\balready (?:been )?(executed|approved|rejected|accepted|cancelled|expired|failed)\b/i;

/** The proposal was decided elsewhere, so approving or rejecting it can't work. */
export function isProposalNoLongerPendingError(message: string): boolean {
  return PROPOSAL_NOT_PENDING_PATTERN.test(message);
}

/** Approved or executed elsewhere: a run exists or is about to. */
export function isProposalAlreadyLaunchedError(message: string): boolean {
  const match = PROPOSAL_NOT_PENDING_PATTERN.exec(message);
  const state = match?.[1].toLowerCase();
  return state === "executed" || state === "approved";
}

/** Turns "Proposal <uuid> is already executed" into something a person can read. */
export function readableProposalError(message: string): string {
  const match = PROPOSAL_NOT_PENDING_PATTERN.exec(message);
  if (!match) return message;
  switch (match[1].toLowerCase()) {
    case "executed":
    case "approved":
      return tShared("This was already approved, so the run has started.");
    case "rejected":
      return tShared("This was already dismissed.");
    case "accepted":
      return tShared("This implementation was already accepted.");
    default:
      return tShared("This request is no longer waiting for approval.");
  }
}

export function tryParseImplementationProposal(
  data: unknown
): ImplementationProposal | null {
  try {
    return parseImplementationProposal(data);
  } catch {
    return null;
  }
}

export function parseListPendingProposal(
  data: unknown,
  taskId: string
): ImplementationProposal | null {
  if (!isRecord(data) || data.pendingProposal == null) return null;
  const parsed = tryParseImplementationProposal(data.pendingProposal);
  if (!parsed || parsed.taskId !== taskId) return null;
  if (parsed.status !== "pending") return null;
  if (parsed.autoApproved === true) return null;
  return parsed;
}

export function parseImplementationListResult(
  data: unknown,
  taskId: string
): ImplementationListResult {
  return {
    items: parseImplementationRuns(data),
    pendingProposal: parseListPendingProposal(data, taskId),
  };
}

export function disconnectedCodingAgentStatus(
  provider: CodingAgentProvider
): CodingAgentConnectionStatus {
  return {
    connected: false,
    provider,
    displayName: null,
    validatedAt: null,
    lastError: null,
    isDefault: false,
  };
}

export function parseImplementationSuggestResult(
  data: unknown
): ImplementationSuggestResult {
  const record = isRecord(data) ? data : {};
  const repoFullName = asTrimmedString(record.repoFullName);
  return {
    repoFullName:
      repoFullName && isRepoFullName(repoFullName) ? repoFullName : null,
    baseBranch: asTrimmedString(record.baseBranch),
    preferredProvider: isCodingAgentProvider(record.preferredProvider)
      ? record.preferredProvider
      : null,
  };
}

export function assertImplementationPreflightInput(
  input: unknown
): ImplementationPreflightInput {
  if (!isRecord(input)) {
    throw new Error("Invalid preflight request");
  }

  const repo = asTrimmedString(input.repo);
  if (!repo || !isRepoFullName(repo)) {
    throw new Error(tShared("Use owner/name."));
  }

  const branch = asTrimmedString(input.branch);
  if (!branch) {
    throw new Error("Choose a branch.");
  }

  if (
    input.provider !== undefined &&
    input.provider !== null &&
    !isCodingAgentProvider(input.provider)
  ) {
    throw new Error(tShared("Choose a coding agent."));
  }

  return {
    repo,
    branch,
    ...(isCodingAgentProvider(input.provider)
      ? { provider: input.provider }
      : {}),
  };
}

export function parseImplementationPreflightResult(
  data: unknown
): ImplementationPreflightResult {
  const record = isRecord(data) ? data : {};
  const repoFullName = asTrimmedString(record.repoFullName);
  const errors = Array.isArray(record.errors)
    ? record.errors
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
    : [];

  return {
    ok: record.ok === true,
    provider: isCodingAgentProvider(record.provider) ? record.provider : null,
    repoFullName:
      repoFullName && isRepoFullName(repoFullName) ? repoFullName : null,
    branch: asTrimmedString(record.branch),
    errors,
  };
}

export function joinPreflightErrors(errors: string[]): string {
  const joined = errors
    .map((item) => item.trim())
    .filter(Boolean)
    .join(" ");
  return joined || "Can't implement with these settings.";
}

export function parseCodingAgentConnectionStatus(
  data: unknown,
  provider: CodingAgentProvider
): CodingAgentConnectionStatus {
  const record = isRecord(data) ? data : {};
  const validatedAt = asTrimmedString(record.validatedAt);
  // The gateway sets connected=false once the vendor rejects the saved key,
  // even though validatedAt still records the last good check.
  const connected =
    typeof record.connected === "boolean"
      ? record.connected
      : Boolean(validatedAt);

  return {
    ...disconnectedCodingAgentStatus(provider),
    connected,
    displayName: asTrimmedString(record.displayName),
    validatedAt,
    lastError: connected ? null : asTrimmedString(record.lastError),
    isDefault: record.isDefault === true,
  };
}
