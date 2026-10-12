import { useMemo, useState } from "react";
import type {
  CodingAgentProvider,
  RepoBinding,
  UpsertRepoBindingInput,
} from "@shared/types";
import {
  isCodingAgentProvider,
  isRepoFullName,
} from "@shared/lib/implementation";
import { Button } from "@renderer/components/ui/button";
import { Input } from "@renderer/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
import {
  useGithubBranches,
  useGithubRepos,
} from "@renderer/features/implementations/hooks/use-implementation-queries";
import { useCodingAgentStatus } from "@renderer/features/integrations/hooks/use-coding-agent-queries";
import {
  useJiraProjects,
  useJiraStatus,
} from "@renderer/features/integrations/hooks/use-jira-queries";
import { toLinearTeamOptions } from "@renderer/features/integrations/lib/linear-team-options";
import {
  useLinearStatus,
  useLinearTeams,
} from "@renderer/features/tasks/hooks/use-external-task-queries";
import { cleanIpcErrorMessage } from "@renderer/lib/ipc-error";
import { t } from "@renderer/lib/i18n";
import {
  useCreateRepoBinding,
  useDeleteRepoBinding,
  useRepoBindings,
  useUpdateRepoBinding,
} from "../hooks/use-repo-binding-queries";

type ScopeChoice = "organization" | "linear" | "jira" | "folder";
const NONE_PROVIDER = "none";

type Draft = {
  repoFullName: string;
  baseBranch: string;
  preferredProvider: CodingAgentProvider | null;
  scope: ScopeChoice;
  linearTeamId: string;
  jiraProjectId: string;
  /** Folder defaults are made elsewhere; editing one here must keep its folder. */
  folderId: string | null;
};

const emptyDraft: Draft = {
  repoFullName: "",
  baseBranch: "",
  preferredProvider: null,
  scope: "organization",
  linearTeamId: "",
  jiraProjectId: "",
  folderId: null,
};

function providerLabel(provider: CodingAgentProvider | null): string {
  if (provider === "tembo") return "Tembo";
  if (provider === "cursor") return "Cursor";
  return t("No preference");
}

function draftFromBinding(binding: RepoBinding): Draft {
  return {
    repoFullName: binding.repoFullName,
    baseBranch: binding.baseBranch,
    preferredProvider: binding.preferredProvider,
    scope: binding.linearTeamId
      ? "linear"
      : binding.jiraProjectId
        ? "jira"
        : binding.folderId
          ? "folder"
          : "organization",
    linearTeamId: binding.linearTeamId ?? "",
    jiraProjectId: binding.jiraProjectId ?? "",
    folderId: binding.folderId,
  };
}

function draftToInput(draft: Draft): UpsertRepoBindingInput {
  return {
    repoFullName: draft.repoFullName.trim(),
    baseBranch: draft.baseBranch.trim(),
    preferredProvider: draft.preferredProvider,
    linearTeamId:
      draft.scope === "linear" ? draft.linearTeamId.trim() || null : null,
    jiraProjectId:
      draft.scope === "jira" ? draft.jiraProjectId.trim() || null : null,
    folderId: draft.scope === "folder" ? draft.folderId : null,
  };
}

function BindingScopeLabel({
  binding,
  linearLabel,
  jiraLabel,
}: {
  binding: RepoBinding;
  linearLabel: string | null;
  jiraLabel: string | null;
}) {
  if (binding.linearTeamId) {
    return <>{linearLabel ?? t("Linear team")}</>;
  }
  if (binding.jiraProjectId) {
    return <>{jiraLabel ?? t("Jira project")}</>;
  }
  if (binding.folderId) {
    return <>{t("Folder")}</>;
  }
  return <>{t("Organization")}</>;
}

export function RepositoryDefaultsSettings({
  canConfigure,
}: {
  canConfigure: boolean;
}) {
  const bindingsQuery = useRepoBindings(true);
  const reposQuery = useGithubRepos(true);
  const linearStatus = useLinearStatus();
  const jiraStatus = useJiraStatus();
  const linearConnected = linearStatus.data?.connected === true;
  const jiraConnected = jiraStatus.data?.connected === true;
  const linearTeams = useLinearTeams(linearConnected);
  const jiraProjects = useJiraProjects(jiraConnected);
  const cursorStatus = useCodingAgentStatus("cursor");
  const temboStatus = useCodingAgentStatus("tembo");
  const createBinding = useCreateRepoBinding();
  const updateBinding = useUpdateRepoBinding();
  const deleteBinding = useDeleteRepoBinding();

  const [draft, setDraft] = useState<Draft | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Only a definite "not connected" warns; a pending or failed check doesn't.
  const agentDisconnected = (provider: CodingAgentProvider | null): boolean => {
    if (!provider) return false;
    const status = provider === "cursor" ? cursorStatus : temboStatus;
    return status.data?.connected === false;
  };
  const agentOptionLabel = (provider: CodingAgentProvider): string =>
    agentDisconnected(provider)
      ? t("{provider} (not connected)", { provider: providerLabel(provider) })
      : providerLabel(provider);

  const linearOptions = useMemo(
    () => toLinearTeamOptions(linearTeams.data ?? []),
    [linearTeams.data]
  );
  const repoOptions = useMemo(
    () =>
      (reposQuery.data ?? [])
        .filter((repo) => isRepoFullName(repo.fullName))
        .map((repo) => ({
          value: repo.fullName,
          label: repo.fullName,
          defaultBranch: repo.defaultBranch,
        })),
    [reposQuery.data]
  );

  const selectedRepo = draft?.repoFullName ?? null;
  const branchesQuery = useGithubBranches(
    selectedRepo && isRepoFullName(selectedRepo) ? selectedRepo : null,
    Boolean(draft)
  );
  const branchOptions = useMemo(() => {
    const names = (branchesQuery.data ?? []).map((branch) => branch.name);
    if (draft?.baseBranch && !names.includes(draft.baseBranch)) {
      return [draft.baseBranch, ...names];
    }
    return names;
  }, [branchesQuery.data, draft?.baseBranch]);

  const linearNameById = useMemo(() => {
    const names = new Map<string, string>();
    for (const option of linearOptions) {
      names.set(option.value, option.label);
    }
    return names;
  }, [linearOptions]);

  const jiraNameById = useMemo(() => {
    const names = new Map<string, string>();
    for (const project of jiraProjects.data ?? []) {
      names.set(project.id, `${project.name} (${project.key})`);
    }
    return names;
  }, [jiraProjects.data]);

  const bindings = bindingsQuery.data ?? [];
  const formBusy = createBinding.isPending || updateBinding.isPending;
  const scopeOptions = useMemo(() => {
    const options: { value: ScopeChoice; label: string }[] = [
      { value: "organization", label: t("Organization") },
    ];
    if (linearConnected || draft?.scope === "linear") {
      options.push({ value: "linear", label: t("Linear team") });
    }
    if (jiraConnected || draft?.scope === "jira") {
      options.push({ value: "jira", label: t("Jira project") });
    }
    if (draft?.folderId) {
      options.push({ value: "folder", label: t("Folder") });
    }
    return options;
  }, [draft?.folderId, draft?.scope, jiraConnected, linearConnected]);

  const openCreate = () => {
    setConfirmDeleteId(null);
    setEditingId(null);
    setFormError(null);
    setDraft({ ...emptyDraft });
  };

  const openEdit = (binding: RepoBinding) => {
    setConfirmDeleteId(null);
    setEditingId(binding.id);
    setFormError(null);
    setDraft(draftFromBinding(binding));
  };

  const cancelForm = () => {
    setEditingId(null);
    setFormError(null);
    setDraft(null);
  };

  const changeRepo = (repoFullName: string) => {
    const listed = repoOptions.find((repo) => repo.value === repoFullName);
    setDraft((current) =>
      current
        ? {
            ...current,
            repoFullName,
            baseBranch: listed?.defaultBranch?.trim() || current.baseBranch,
          }
        : current
    );
  };

  const saveDraft = async () => {
    if (!draft) return;
    if (!isRepoFullName(draft.repoFullName)) {
      setFormError(t("Use owner/name."));
      return;
    }
    if (!draft.baseBranch.trim()) {
      setFormError(t("Choose a branch."));
      return;
    }
    if (draft.scope === "linear" && !draft.linearTeamId.trim()) {
      setFormError(t("Choose a Linear team."));
      return;
    }
    if (draft.scope === "jira" && !draft.jiraProjectId.trim()) {
      setFormError(t("Choose a Jira project."));
      return;
    }

    const body = draftToInput(draft);
    setFormError(null);
    try {
      if (editingId) {
        await updateBinding.mutateAsync({ id: editingId, body });
      } else {
        await createBinding.mutateAsync(body);
      }
      cancelForm();
    } catch (cause) {
      setFormError(cleanIpcErrorMessage(cause));
    }
  };

  const removeBinding = async (id: string) => {
    setBusyId(id);
    setFormError(null);
    try {
      await deleteBinding.mutateAsync(id);
      if (editingId === id) cancelForm();
      setConfirmDeleteId(null);
    } catch (cause) {
      setFormError(cleanIpcErrorMessage(cause));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-medium text-muted-foreground">
          {t("Repository defaults")}
        </label>
        {canConfigure && !draft ? (
          <Button type="button" variant="ghost" size="xs" onClick={openCreate}>
            {t("Add")}
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        {t("Prefill Implement with a repo, branch, and Cursor or Tembo.")}
      </p>

      {bindingsQuery.isLoading ? (
        <p className="text-xs text-muted-foreground">
          {t("Loading defaults…")}
        </p>
      ) : bindingsQuery.isError ? (
        <div className="flex items-center gap-2 text-xs text-destructive">
          <span>{cleanIpcErrorMessage(bindingsQuery.error)}</span>
          <button
            type="button"
            onClick={() => void bindingsQuery.refetch()}
            className="underline hover:no-underline"
          >
            {t("Retry")}
          </button>
        </div>
      ) : bindings.length === 0 && !draft ? (
        <p className="text-xs text-muted-foreground">{t("No defaults yet.")}</p>
      ) : (
        <ul className="space-y-1">
          {bindings.map((binding) => (
            <li
              key={binding.id}
              className="flex items-baseline justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="truncate text-xs text-muted-foreground">
                  {binding.repoFullName}
                  {" · "}
                  {binding.baseBranch}
                  {" · "}
                  {providerLabel(binding.preferredProvider)}
                  {" · "}
                  <BindingScopeLabel
                    binding={binding}
                    linearLabel={
                      binding.linearTeamId
                        ? (linearNameById.get(binding.linearTeamId) ?? null)
                        : null
                    }
                    jiraLabel={
                      binding.jiraProjectId
                        ? (jiraNameById.get(binding.jiraProjectId) ?? null)
                        : null
                    }
                  />
                </p>
                {binding.preferredProvider &&
                agentDisconnected(binding.preferredProvider) ? (
                  <p className="text-xs text-warning">
                    {t(
                      "{provider} isn't connected, so Implement won't use it here.",
                      {
                        provider: providerLabel(binding.preferredProvider),
                      }
                    )}
                  </p>
                ) : null}
              </div>
              {canConfigure ? (
                confirmDeleteId === binding.id ? (
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="text-xs text-muted-foreground">
                      {t("Delete this default?")}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setConfirmDeleteId(null)}
                      disabled={busyId === binding.id}
                    >
                      {t("Cancel")}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      className="text-destructive"
                      onClick={() => void removeBinding(binding.id)}
                      disabled={busyId === binding.id}
                    >
                      {busyId === binding.id ? t("Deleting…") : t("Delete")}
                    </Button>
                  </div>
                ) : (
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => openEdit(binding)}
                      disabled={formBusy}
                    >
                      {t("Edit")}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setConfirmDeleteId(binding.id)}
                      disabled={busyId === binding.id}
                    >
                      {t("Delete")}
                    </Button>
                  </div>
                )
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {draft && canConfigure ? (
        <div className="space-y-2 pt-1">
          <Select
            value={draft.repoFullName || undefined}
            onValueChange={changeRepo}
            disabled={reposQuery.isLoading}
          >
            <SelectTrigger className="w-full">
              <SelectValue
                placeholder={
                  reposQuery.isLoading
                    ? t("Loading repositories…")
                    : t("Repository")
                }
              />
            </SelectTrigger>
            <SelectContent>
              {draft.repoFullName &&
              !repoOptions.some((repo) => repo.value === draft.repoFullName) ? (
                <SelectItem value={draft.repoFullName}>
                  {draft.repoFullName}
                </SelectItem>
              ) : null}
              {repoOptions.map((repo) => (
                <SelectItem key={repo.value} value={repo.value}>
                  {repo.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {reposQuery.isError ? (
            <div className="flex items-center gap-2 text-xs text-destructive">
              <span>
                {t("Couldn't load repositories.")}{" "}
                {cleanIpcErrorMessage(reposQuery.error)}
              </span>
              <button
                type="button"
                onClick={() => void reposQuery.refetch()}
                className="underline hover:no-underline"
              >
                {t("Retry")}
              </button>
            </div>
          ) : !reposQuery.isLoading && repoOptions.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t(
                "No repositories found. Give the Collabute GitHub App access to a repository first."
              )}
            </p>
          ) : null}

          {branchOptions.length > 0 ? (
            <Select
              value={draft.baseBranch || undefined}
              onValueChange={(baseBranch) =>
                setDraft((current) =>
                  current ? { ...current, baseBranch } : current
                )
              }
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t("Branch")} />
              </SelectTrigger>
              <SelectContent>
                {branchOptions.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Input
              aria-label={t("Branch")}
              value={draft.baseBranch}
              onChange={(event) =>
                setDraft((current) =>
                  current
                    ? { ...current, baseBranch: event.target.value }
                    : current
                )
              }
              placeholder={
                branchesQuery.isLoading ? t("Loading branches…") : t("Branch")
              }
              className="h-8 text-xs"
            />
          )}

          <Select
            value={draft.preferredProvider ?? NONE_PROVIDER}
            onValueChange={(value) =>
              setDraft((current) =>
                current
                  ? {
                      ...current,
                      preferredProvider: isCodingAgentProvider(value)
                        ? value
                        : null,
                    }
                  : current
              )
            }
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder={t("Provider")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE_PROVIDER}>
                {t("No preference")}
              </SelectItem>
              <SelectItem value="cursor">
                {agentOptionLabel("cursor")}
              </SelectItem>
              <SelectItem value="tembo">{agentOptionLabel("tembo")}</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={draft.scope}
            onValueChange={(value) =>
              setDraft((current) =>
                current
                  ? {
                      ...current,
                      scope:
                        value === "linear" ||
                        value === "jira" ||
                        value === "folder"
                          ? value
                          : "organization",
                    }
                  : current
              )
            }
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder={t("Scope")} />
            </SelectTrigger>
            <SelectContent>
              {scopeOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {draft.scope === "linear" ? (
            <Select
              value={draft.linearTeamId || undefined}
              onValueChange={(linearTeamId) =>
                setDraft((current) =>
                  current ? { ...current, linearTeamId } : current
                )
              }
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t("Linear team")} />
              </SelectTrigger>
              <SelectContent>
                {linearOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}

          {draft.scope === "jira" ? (
            <Select
              value={draft.jiraProjectId || undefined}
              onValueChange={(jiraProjectId) =>
                setDraft((current) =>
                  current ? { ...current, jiraProjectId } : current
                )
              }
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t("Jira project")} />
              </SelectTrigger>
              <SelectContent>
                {(jiraProjects.data ?? []).map((project) => (
                  <SelectItem key={project.id} value={project.id}>
                    {project.name} ({project.key})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}

          <div className="flex items-center justify-end gap-1">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={cancelForm}
              disabled={formBusy}
            >
              {t("Cancel")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => void saveDraft()}
              disabled={formBusy}
            >
              {editingId ? t("Save") : t("Add default")}
            </Button>
          </div>
        </div>
      ) : null}

      {formError ? (
        <p role="alert" className="text-xs text-destructive">
          {formError}
        </p>
      ) : null}
    </div>
  );
}
