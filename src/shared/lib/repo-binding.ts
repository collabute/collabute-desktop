import {
  type CodingAgentProvider,
  type RepoBinding,
  type UpsertRepoBindingInput,
} from "../types";
import { isCodingAgentProvider, isRepoFullName } from "./implementation";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asTrimmedString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

function asNullableScopeId(value: unknown): string | null {
  return asTrimmedString(value);
}

function scopedBindingIds(input: {
  linearTeamId: string | null;
  jiraProjectId: string | null;
  folderId: string | null;
}): number {
  return [
    Boolean(input.linearTeamId),
    Boolean(input.jiraProjectId),
    Boolean(input.folderId),
  ].filter(Boolean).length;
}

export function isValidRepoBindingScope(input: {
  linearTeamId: string | null;
  jiraProjectId: string | null;
  folderId: string | null;
}): boolean {
  const count = scopedBindingIds(input);
  return count === 0 || count === 1;
}

function parsePreferredProvider(
  value: unknown
): CodingAgentProvider | null {
  return isCodingAgentProvider(value) ? value : null;
}

export function parseRepoBinding(value: unknown): RepoBinding | null {
  if (!isRecord(value)) return null;
  const id = asTrimmedString(value.id);
  const repoFullName = asTrimmedString(value.repoFullName);
  const baseBranch = asTrimmedString(value.baseBranch);
  if (!id || !repoFullName || !isRepoFullName(repoFullName) || !baseBranch) {
    return null;
  }

  const linearTeamId = asNullableScopeId(value.linearTeamId);
  const jiraProjectId = asNullableScopeId(value.jiraProjectId);
  const folderId = asNullableScopeId(value.folderId);
  if (!isValidRepoBindingScope({ linearTeamId, jiraProjectId, folderId })) {
    return null;
  }

  const organizationId = asTrimmedString(value.organizationId);

  return {
    id,
    ...(organizationId ? { organizationId } : {}),
    repoFullName,
    baseBranch,
    preferredProvider: parsePreferredProvider(value.preferredProvider),
    linearTeamId,
    jiraProjectId,
    folderId,
  };
}

export function parseRepoBindings(data: unknown): RepoBinding[] {
  const items =
    isRecord(data) && Array.isArray(data.items)
      ? data.items
      : Array.isArray(data)
        ? data
        : [];

  return items
    .map((item) => parseRepoBinding(item))
    .filter((binding): binding is RepoBinding => binding !== null);
}

export function assertUpsertRepoBindingInput(
  input: unknown
): UpsertRepoBindingInput {
  if (!isRecord(input)) {
    throw new Error("Invalid repository default");
  }

  const repoFullName = asTrimmedString(input.repoFullName);
  if (!repoFullName || !isRepoFullName(repoFullName)) {
    throw new Error("Use owner/name.");
  }

  const baseBranch = asTrimmedString(input.baseBranch);
  if (!baseBranch) {
    throw new Error("Choose a branch.");
  }

  if (
    input.preferredProvider !== undefined &&
    input.preferredProvider !== null &&
    !isCodingAgentProvider(input.preferredProvider)
  ) {
    throw new Error("Choose Cursor or Tembo.");
  }

  const linearTeamId = asNullableScopeId(input.linearTeamId);
  const jiraProjectId = asNullableScopeId(input.jiraProjectId);
  const folderId = asNullableScopeId(input.folderId);
  if (!isValidRepoBindingScope({ linearTeamId, jiraProjectId, folderId })) {
    throw new Error("Choose organization, a Linear team, or a Jira project.");
  }

  return {
    repoFullName,
    baseBranch,
    preferredProvider: parsePreferredProvider(input.preferredProvider),
    linearTeamId,
    jiraProjectId,
    folderId,
  };
}
