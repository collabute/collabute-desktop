import {
  IMPLEMENTATION_RUN_STATUSES,
  type CodingAgentConnectionStatus,
  type CodingAgentProvider,
  type CreateImplementationInput,
  type GithubBranchSummary,
  type GithubRepoSummary,
  type ImplementationListResult,
  type ImplementationProposal,
  type ImplementationRun,
  type ImplementationRunStatus,
} from "../types";

export const REPO_FULL_NAME_PATTERN = /^[^/\s]+\/[^/\s]+$/;

export function isRepoFullName(value: string): boolean {
  return REPO_FULL_NAME_PATTERN.test(value.trim());
}

export function isCodingAgentProvider(
  value: unknown
): value is CodingAgentProvider {
  return value === "cursor" || value === "tembo";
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
    throw new Error("Use owner/name.");
  }

  if (!isCodingAgentProvider(input.provider)) {
    throw new Error("Choose Cursor or Tembo.");
  }

  const branch = asTrimmedString(input.branch);

  return {
    taskId,
    repo,
    provider: input.provider,
    ...(branch ? { branch } : {}),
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

export function parseGithubBranchSummaries(data: unknown): GithubBranchSummary[] {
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

function parseImplementationRun(value: unknown): ImplementationRun | null {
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
    externalRunId: asTrimmedString(value.externalRunId),
    error: asTrimmedString(value.error),
    createdAt: asTrimmedString(value.createdAt) ?? "",
    updatedAt: asTrimmedString(value.updatedAt) ?? "",
  };
}

export function parseImplementationRuns(data: unknown): ImplementationRun[] {
  const items =
    isRecord(data) && Array.isArray(data.items) ? data.items : [];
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

  return {
    proposalId,
    status: asTrimmedString(data.status) ?? "pending",
    autoApproved: data.autoApproved === true,
    actionType: "launch_implementation",
    provider: data.provider,
    repoFullName,
    branch: asTrimmedString(data.branch) ?? "",
    taskId,
  };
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

export function parseCodingAgentConnectionStatus(
  data: unknown,
  provider: CodingAgentProvider
): CodingAgentConnectionStatus {
  const record = isRecord(data) ? data : {};
  const validatedAt = asTrimmedString(record.validatedAt);
  const connected = record.connected === true || Boolean(validatedAt);

  return {
    ...disconnectedCodingAgentStatus(provider),
    connected,
    displayName: asTrimmedString(record.displayName),
    validatedAt,
    lastError: connected ? null : asTrimmedString(record.lastError),
    isDefault: record.isDefault === true,
  };
}
