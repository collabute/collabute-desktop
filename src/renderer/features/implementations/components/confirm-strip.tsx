import { t } from "@renderer/lib/i18n";
import {
  ChatCardHeader,
  ServiceLogo,
  StatusPill,
  chatTextareaClass,
} from "@renderer/features/chat/components/chat-card";
import { useId } from "react";
import type { CodingAgentProvider } from "@shared/types";
import {
  CODING_AGENT_SETUP,
  codingAgentLabel,
  IMPLEMENTATION_PROMPT_MAX_LENGTH,
  isCodingAgentProvider,
  isRepoFullName,
} from "@shared/lib/implementation";
import { Button } from "@renderer/components/ui/button";
import { Textarea } from "@renderer/components/ui/textarea";
import { useConfirmationHotkeys } from "@renderer/features/chat/components/artifacts/use-confirmation-hotkeys";
import {
  QuietFieldRow,
  QuietInput,
  QuietSearchSelect,
  QuietSelect,
} from "./quiet-field";

export type ConfirmStripMissing =
  | "github"
  | "github_unchecked"
  | "coding_agent"
  | "coding_agent_unchecked"
  | "repos"
  | null;

export type ConfirmStripProps = {
  title: string;
  summary?: string;
  consequence?: string;
  repo: string | null;
  repoOptions: { value: string; label: string }[];
  repoRequired: boolean;
  provider: CodingAgentProvider | null;
  providerOptions: Array<{
    value: CodingAgentProvider;
    label: string;
    connected: boolean;
  }>;
  /** The agent the user asked for can't run, so `provider` is a fallback. */
  requestedProviderUnavailable?: {
    provider: CodingAgentProvider;
    reason: "not_connected" | "no_access";
  } | null;
  branch?: string | null;
  branchOptions?: { value: string; label: string; hint?: string }[];
  branchesLoading?: boolean;
  branchesError?: string | null;
  primaryLabel: string;
  secondaryLabel?: string;
  busy?: boolean;
  fieldsLocked?: boolean;
  /**
   * Follow-ups reuse the original run's agent, repo, and branch (the gateway
   * ignores changes), so show them as fixed text instead of pickers.
   */
  fixedContext?: boolean;
  /** Small muted line under the title, e.g. "Last run: Failed". */
  context?: string | null;
  /** The reviewer's change request carried by a follow-up proposal. */
  note?: string | null;
  instructions?: string;
  onChangeInstructions?: (value: string) => void;
  error?: string | null;
  missing?: ConfirmStripMissing;
  onChangeRepo: (repo: string) => void;
  onChangeProvider: (provider: CodingAgentProvider) => void;
  onChangeBranch?: (branch: string) => void;
  onRetryBranches?: () => void;
  onRetryConnections?: () => void;
  onConfirm: () => void;
  onCancel?: () => void;
  onOpenSettings?: (target: "github" | CodingAgentProvider) => void;
};

function isValidRepo(value: string | null): boolean {
  return Boolean(value && isRepoFullName(value));
}

function missingCopy(
  missing:
    | "github"
    | "github_unchecked"
    | "coding_agent"
    | "coding_agent_unchecked"
): {
  message: string;
  actionLabel: string;
  target: "github" | CodingAgentProvider | "retry";
} {
  if (missing === "github") {
    return {
      message: t("Connect GitHub to choose a repository."),
      actionLabel: t("Connect GitHub"),
      target: "github",
    };
  }
  if (missing === "github_unchecked") {
    return {
      message: t("Couldn't check your GitHub connection."),
      actionLabel: t("Retry"),
      target: "retry",
    };
  }
  if (missing === "coding_agent_unchecked") {
    return {
      message: t("Couldn't check your coding-agent connections."),
      actionLabel: t("Retry"),
      target: "retry",
    };
  }
  return {
    message: t("Connect Cursor, Tembo, or Devin in Settings."),
    actionLabel: t("Open Settings"),
    target: "cursor",
  };
}

function providerLabel(
  provider: CodingAgentProvider | null,
  options: ConfirmStripProps["providerOptions"]
): string | null {
  if (!provider) return null;
  return (
    options.find((option) => option.value === provider)?.label ??
    codingAgentLabel(provider)
  );
}

export function ConfirmStrip({
  title,
  summary,
  consequence,
  repo,
  repoOptions,
  repoRequired,
  provider,
  providerOptions,
  requestedProviderUnavailable,
  branch,
  branchOptions = [],
  branchesLoading = false,
  branchesError = null,
  primaryLabel,
  secondaryLabel = t("Cancel"),
  busy = false,
  fieldsLocked = false,
  fixedContext = false,
  context,
  note,
  instructions = "",
  onChangeInstructions,
  error,
  missing = null,
  onChangeRepo,
  onChangeProvider,
  onChangeBranch,
  onRetryBranches,
  onRetryConnections,
  onConfirm,
  onCancel,
  onOpenSettings,
}: ConfirmStripProps) {
  const errorId = useId();
  const instructionsId = useId();
  const connectedProviders = providerOptions.filter(
    (option) => option.connected
  );
  const noProvider = connectedProviders.length === 0;
  const showProviderSelect = connectedProviders.length > 1;
  const typedRepo = missing === "repos" || repoOptions.length === 0;
  const repoValue = repo?.trim() ?? "";
  const repoLooksWrong =
    typedRepo && repoValue.length > 0 && !isValidRepo(repo);

  const blocked =
    missing === "github" || missing === "github_unchecked"
      ? missingCopy(missing)
      : missing === "coding_agent_unchecked"
        ? missingCopy("coding_agent_unchecked")
        : missing === "coding_agent" || (typedRepo && noProvider)
          ? missingCopy("coding_agent")
          : null;
  const blockedTarget = blocked?.target;
  const blockedAction =
    blockedTarget === "retry"
      ? onRetryConnections
      : blockedTarget && onOpenSettings
        ? () => onOpenSettings(blockedTarget)
        : undefined;

  // A follow-up keeps the run's branch, which may be 'HEAD' or past the first
  // page of branches; don't make it match the list.
  const branchReady =
    fixedContext ||
    !onChangeBranch ||
    (isValidRepo(repo) &&
      !branchesLoading &&
      !branchesError &&
      Boolean(branch?.trim()) &&
      branchOptions.some((option) => option.value === branch));

  const canConfirm =
    !busy &&
    !blocked &&
    Boolean(provider) &&
    (!repoRequired || isValidRepo(repo)) &&
    branchReady;

  useConfirmationHotkeys(
    !busy && !blocked,
    () => {
      if (canConfirm) onConfirm();
    },
    () => onCancel?.()
  );

  const workSummary = summary?.trim();
  const showSummary = Boolean(
    workSummary &&
    workSummary !== title.trim() &&
    !title.trim().toLowerCase().includes(workSummary.toLowerCase())
  );
  const consequenceText = consequence?.trim() ?? "";
  const showConsequence = Boolean(
    consequenceText &&
    consequenceText !== title.trim() &&
    consequenceText !== workSummary &&
    !consequenceText.toLowerCase().startsWith(title.trim().toLowerCase())
  );

  const lockedProvider = providerLabel(provider, providerOptions);
  const shownBranchesError = fixedContext ? null : branchesError;
  const showBranch = Boolean(onChangeBranch) && isValidRepo(repo);
  const fieldsDisabled = busy || fieldsLocked;

  const submit = () => {
    if (canConfirm) onConfirm();
  };

  return (
    <section
      aria-busy={busy || undefined}
      aria-labelledby={errorId + "-title"}
      data-slot="chat-card"
      data-state={busy ? "running" : "pending"}
      className="relative w-full overflow-hidden rounded-[14px] border border-border bg-card shadow-chat"
    >
      {busy ? <span aria-hidden="true" className="chat-card-progress" /> : null}
      <ChatCardHeader
        logo={<ServiceLogo provider="github" />}
        verb={t("Implement")}
        target={t("Coding agent")}
        status={
          blocked ? (
            <StatusPill tone="warning">{t("Setup needed")}</StatusPill>
          ) : busy ? (
            <StatusPill tone="running">{t("Working")}</StatusPill>
          ) : (
            <StatusPill tone="pending">{t("Needs approval")}</StatusPill>
          )
        }
      />
      <div className="px-3.5 pb-3.5 pt-2.5">
        <h2
          id={errorId + "-title"}
          dir="auto"
          className="text-pretty text-[15px] font-medium leading-[22px] text-foreground"
        >
          {title}
        </h2>
        {showSummary ? (
          <p className="mt-1 text-pretty text-small leading-5 text-muted-foreground">
            {workSummary}
          </p>
        ) : null}
        {showConsequence ? (
          <p className="mt-1 text-xs leading-4 text-chat-faint">
            {consequenceText}
          </p>
        ) : null}
        {context?.trim() ? (
          <p className="mt-1 text-caption leading-4 text-muted-foreground">
            {context.trim()}
          </p>
        ) : null}
        {note?.trim() ? (
          <p className="mt-1.5 whitespace-pre-line text-pretty text-meta leading-4 text-foreground/80">
            <span className="text-muted-foreground">
              {t("Requested change:")}{" "}
            </span>
            {note.trim()}
          </p>
        ) : null}

        {blocked ? (
          <div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <p
              role={blocked.target === "retry" ? "alert" : undefined}
              className="text-meta leading-4 text-muted-foreground"
            >
              {blocked.message}
            </p>
            {blockedAction ? (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="h-auto px-0 text-meta text-foreground"
                onClick={blockedAction}
              >
                {blocked.actionLabel}
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="-mx-3.5 -mb-3.5 mt-3 border-t border-border bg-chat-inset px-3.5 py-2.5">
            {onChangeInstructions ? (
              <div className="mb-3 space-y-1">
                <label
                  htmlFor={instructionsId}
                  className="text-meta font-medium leading-4 text-foreground"
                >
                  {t("What should change?")}
                </label>
                <Textarea
                  id={instructionsId}
                  value={instructions}
                  onChange={(event) => onChangeInstructions(event.target.value)}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" &&
                      (event.metaKey || event.ctrlKey)
                    ) {
                      event.preventDefault();
                      submit();
                    }
                  }}
                  disabled={fieldsDisabled}
                  maxLength={IMPLEMENTATION_PROMPT_MAX_LENGTH}
                  rows={3}
                  placeholder={t(
                    "Describe what to fix or add. The agent also sees the task and the pull request."
                  )}
                  className={chatTextareaClass}
                />
              </div>
            ) : null}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              {fixedContext ? (
                <p className="min-w-0 truncate text-meta leading-4 text-muted-foreground">
                  {[lockedProvider, repo, branch?.trim() || null]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              ) : (
                <QuietFieldRow>
                  {typedRepo ? (
                    <QuietInput
                      aria-label={t("Repository")}
                      value={repo ?? ""}
                      onChange={onChangeRepo}
                      onEnter={submit}
                      disabled={fieldsDisabled}
                      placeholder="owner/name"
                      invalid={repoLooksWrong}
                      describedBy={
                        repoLooksWrong || error || branchesError
                          ? errorId
                          : undefined
                      }
                      className="w-44"
                    />
                  ) : (
                    <QuietSearchSelect
                      aria-label={t("Repository")}
                      value={repo ?? ""}
                      options={repoOptions}
                      placeholder={t("Choose a repo")}
                      searchPlaceholder={t("Search repositories…")}
                      emptyMessage={t("No repositories found.")}
                      onChange={onChangeRepo}
                      disabled={fieldsDisabled}
                    />
                  )}
                  {showBranch ? (
                    <div className="motion-safe:animate-fade-in">
                      <QuietSearchSelect
                        aria-label={t("Branch")}
                        value={branch ?? ""}
                        options={branchOptions}
                        placeholder={t("Choose a branch")}
                        searchPlaceholder={t("Search branches…")}
                        emptyMessage={t("No branches found.")}
                        loading={branchesLoading}
                        loadingMessage={t("Loading branches…")}
                        errorMessage={branchesError ?? undefined}
                        onRetry={onRetryBranches}
                        onChange={(value) => onChangeBranch?.(value)}
                        disabled={fieldsDisabled}
                      />
                    </div>
                  ) : null}
                  {showProviderSelect ? (
                    <QuietSelect
                      aria-label={t("Coding agent")}
                      value={provider ?? ""}
                      options={providerOptions.map((option) => ({
                        value: option.value,
                        label: option.label,
                        disabled: !option.connected,
                      }))}
                      onChange={(value) => {
                        if (isCodingAgentProvider(value))
                          onChangeProvider(value);
                      }}
                      disabled={fieldsDisabled}
                    />
                  ) : lockedProvider ? (
                    <span className="text-meta leading-4 text-muted-foreground">
                      {lockedProvider}
                    </span>
                  ) : null}
                </QuietFieldRow>
              )}
              <div className="ms-auto flex items-center gap-1">
                {onCancel ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="h-[30px] px-3 text-small text-muted-foreground"
                    disabled={busy}
                    onClick={onCancel}
                  >
                    {secondaryLabel}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  className="h-[30px] px-3 text-small"
                  disabled={!canConfirm}
                  onClick={submit}
                >
                  {busy
                    ? primaryLabel === t("Approve")
                      ? t("Approving…")
                      : primaryLabel === t("Follow up")
                        ? t("Following up…")
                        : t("Implementing…")
                    : primaryLabel}
                </Button>
              </div>
            </div>
          </div>
        )}

        {!blocked && provider && requestedProviderUnavailable ? (
          <p className="mt-2 text-pretty text-caption leading-4 text-foreground">
            {requestedProviderUnavailable.reason === "not_connected"
              ? t("{requested} isn't connected, so this runs on {agent}.", {
                  requested: codingAgentLabel(requestedProviderUnavailable.provider),
                  agent: codingAgentLabel(provider),
                })
              : t("You don't have access to {requested}, so this runs on {agent}.", {
                  requested: codingAgentLabel(requestedProviderUnavailable.provider),
                  agent: codingAgentLabel(provider),
                })}{" "}
            {requestedProviderUnavailable.reason === "not_connected" &&
            onOpenSettings ? (
              <button
                type="button"
                className="font-medium underline underline-offset-2"
                onClick={() =>
                  onOpenSettings(requestedProviderUnavailable.provider)
                }
              >
                {t("Connect {provider}", {
                  provider: codingAgentLabel(
                    requestedProviderUnavailable.provider
                  ),
                })}
              </button>
            ) : null}
          </p>
        ) : null}

        {!blocked && provider ? (
          <p className="mt-2 text-pretty text-caption leading-4 text-muted-foreground">
            {CODING_AGENT_SETUP[provider].requirement}
          </p>
        ) : null}

        {error || repoLooksWrong || shownBranchesError ? (
          <p
            id={errorId}
            role="alert"
            className="mt-2 text-caption leading-4 text-destructive"
          >
            {error ??
              (repoLooksWrong ? t("Enter owner/name.") : shownBranchesError)}
          </p>
        ) : null}
      </div>
    </section>
  );
}
