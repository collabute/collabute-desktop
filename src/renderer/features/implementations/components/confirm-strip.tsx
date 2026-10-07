import { useId } from "react";
import type { CodingAgentProvider } from "@shared/types";
import {
  CODING_AGENT_SETUP,
  codingAgentLabel,
  isCodingAgentProvider,
  isRepoFullName,
} from "@shared/lib/implementation";
import { Button } from "@renderer/components/ui/button";
import { useConfirmationHotkeys } from "@renderer/features/chat/components/artifacts/use-confirmation-hotkeys";
import {
  QuietFieldRow,
  QuietInput,
  QuietSearchSelect,
  QuietSelect,
} from "./quiet-field";

export type ConfirmStripMissing =
  | "github"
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
  branch?: string | null;
  branchOptions?: { value: string; label: string; hint?: string }[];
  branchesLoading?: boolean;
  branchesError?: string | null;
  primaryLabel: string;
  secondaryLabel?: string;
  busy?: boolean;
  fieldsLocked?: boolean;
  error?: string | null;
  missing?: ConfirmStripMissing;
  onChangeRepo: (repo: string) => void;
  onChangeProvider: (provider: CodingAgentProvider) => void;
  onChangeBranch?: (branch: string) => void;
  onRetryBranches?: () => void;
  onRetryConnections?: () => void;
  onConfirm: () => void;
  onCancel?: () => void;
  onOpenSettings?: (target: "github" | "cursor" | "tembo") => void;
};

function isValidRepo(value: string | null): boolean {
  return Boolean(value && isRepoFullName(value));
}

function missingCopy(
  missing: "github" | "coding_agent" | "coding_agent_unchecked"
): {
  message: string;
  actionLabel: string;
  target: "github" | "cursor" | "tembo" | "retry";
} {
  if (missing === "github") {
    return {
      message: "Connect GitHub to choose a repository.",
      actionLabel: "Connect GitHub",
      target: "github",
    };
  }
  if (missing === "coding_agent_unchecked") {
    return {
      message: "Couldn't check your coding-agent connections.",
      actionLabel: "Retry",
      target: "retry",
    };
  }
  return {
    message: "Connect Cursor or Tembo in Settings.",
    actionLabel: "Open Settings",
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
  branch,
  branchOptions = [],
  branchesLoading = false,
  branchesError = null,
  primaryLabel,
  secondaryLabel = "Cancel",
  busy = false,
  fieldsLocked = false,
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
  const connectedProviders = providerOptions.filter((option) => option.connected);
  const noProvider = connectedProviders.length === 0;
  const showProviderSelect = connectedProviders.length > 1;
  const typedRepo = missing === "repos" || repoOptions.length === 0;
  const repoValue = repo?.trim() ?? "";
  const repoLooksWrong = typedRepo && repoValue.length > 0 && !isValidRepo(repo);

  const blocked =
    missing === "github"
      ? missingCopy("github")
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

  const branchReady =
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
  const showBranch = Boolean(onChangeBranch) && isValidRepo(repo);
  const fieldsDisabled = busy || fieldsLocked;

  const submit = () => {
    if (canConfirm) onConfirm();
  };

  return (
    <section
      aria-busy={busy || undefined}
      aria-labelledby={errorId + "-title"}
      className="w-full rounded-2xl border border-border bg-card px-4 py-3.5 shadow-[inset_0_1px_0_0_oklch(1_0_0/0.08)]"
    >
      <h2
        id={errorId + "-title"}
        className="text-pretty text-[15px] font-semibold leading-5 text-foreground"
      >
        {title}
      </h2>
      {showSummary ? (
        <p className="mt-1.5 text-pretty text-[13px] leading-5 text-foreground/80">
          {workSummary}
        </p>
      ) : null}
      {showConsequence ? (
        <p className="mt-1 text-[12px] leading-4 text-muted-foreground">
          {consequenceText}
        </p>
      ) : null}

      {blocked ? (
        <div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <p
            role={blocked.target === "retry" ? "alert" : undefined}
            className="text-[12px] leading-4 text-muted-foreground"
          >
            {blocked.message}
          </p>
          {blockedAction ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="h-auto px-0 text-[12px] text-foreground"
              onClick={blockedAction}
            >
              {blocked.actionLabel}
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border/70 pt-3">
          <QuietFieldRow>
            {typedRepo ? (
              <QuietInput
                aria-label="Repository"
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
                aria-label="Repository"
                value={repo ?? ""}
                options={repoOptions}
                placeholder="Choose a repo"
                searchPlaceholder="Search repositories…"
                emptyMessage="No repositories found."
                onChange={onChangeRepo}
                disabled={fieldsDisabled}
              />
            )}
            {showBranch ? (
              <div className="motion-safe:animate-fade-in">
                <QuietSearchSelect
                  aria-label="Branch"
                  value={branch ?? ""}
                  options={branchOptions}
                  placeholder="Choose a branch"
                  searchPlaceholder="Search branches…"
                  emptyMessage="No branches found."
                  loading={branchesLoading}
                  loadingMessage="Loading branches…"
                  errorMessage={branchesError ?? undefined}
                  onRetry={onRetryBranches}
                  onChange={(value) => onChangeBranch?.(value)}
                  disabled={fieldsDisabled}
                />
              </div>
            ) : null}
            {showProviderSelect ? (
              <QuietSelect
                aria-label="Coding agent"
                value={provider ?? ""}
                options={providerOptions.map((option) => ({
                  value: option.value,
                  label: option.label,
                  disabled: !option.connected,
                }))}
                onChange={(value) => {
                  if (isCodingAgentProvider(value)) onChangeProvider(value);
                }}
                disabled={fieldsDisabled}
              />
            ) : lockedProvider ? (
              <span className="text-[12px] leading-4 text-muted-foreground">
                {lockedProvider}
              </span>
            ) : null}
          </QuietFieldRow>
          <div className="ml-auto flex items-center gap-1">
            {onCancel ? (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="h-auto px-1 text-muted-foreground"
                disabled={busy}
                onClick={onCancel}
              >
                {secondaryLabel}
              </Button>
            ) : null}
            <Button type="button" size="sm" disabled={!canConfirm} onClick={submit}>
              {busy
                ? primaryLabel === "Approve"
                  ? "Approving…"
                  : primaryLabel === "Follow up"
                    ? "Following up…"
                    : "Implementing…"
                : primaryLabel}
            </Button>
          </div>
        </div>
      )}

      {!blocked && provider ? (
        <p className="mt-2 text-pretty text-[11px] leading-4 text-muted-foreground">
          {CODING_AGENT_SETUP[provider].requirement}
        </p>
      ) : null}

      {error || repoLooksWrong || branchesError ? (
        <p
          id={errorId}
          role="alert"
          className="mt-2 text-[11px] leading-4 text-destructive"
        >
          {error ?? (repoLooksWrong ? "Enter owner/name." : branchesError)}
        </p>
      ) : null}
    </section>
  );
}
