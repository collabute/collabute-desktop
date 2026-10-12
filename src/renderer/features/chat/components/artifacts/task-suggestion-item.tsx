import { getTaskFieldLabel } from "@renderer/features/tasks/lib/linear-task-review";
import { getIntlLocale, t } from "@renderer/lib/i18n";
import { Cancel01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { useEffect, useMemo, useState } from "react";
import type {
  LinearTeamMember,
  SuggestionApproveResponse,
  SuggestionModifications,
  SuggestionModifyResponse,
  TaskSuggestion,
} from "@shared/types";
import { getTaskProviderDisplay } from "@renderer/features/tasks/lib/task-provider-display";
import { trackTicketAction } from "@renderer/lib/analytics/helpers";
import { ChatSuggestionEditor } from "./chat-suggestion-editor";
import { Button } from "@renderer/components/ui/button";
import {
  ChatCardDisclosure,
  ChatCardLink,
  ChatCardMeta,
  ChatCardNotice,
  ChatSpinner,
  PropChip,
  PropList,
} from "@renderer/features/chat/components/chat-card";
import { humanizeEnum } from "@renderer/features/chat/lib/humanize-enum";

type ItemState = "pending" | "editing" | "executing" | "approved" | "rejected";

function toDateValue(value?: string | null): string | null {
  if (!value) return null;
  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value
  );
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(getIntlLocale(), {
    month: "short",
    day: "numeric",
  });
}

export function TaskSuggestionItem({
  suggestion,
  teamMembers,
  onApprove,
  onModify,
  onReject,
}: {
  suggestion: TaskSuggestion;
  teamMembers?: LinearTeamMember[];
  onApprove: (
    id: string,
    modifications?: SuggestionModifications
  ) => Promise<SuggestionApproveResponse>;
  onModify: (id: string, prompt: string) => Promise<SuggestionModifyResponse>;
  onReject: (id: string) => Promise<{ success: boolean }>;
}) {
  const [currentSuggestion, setCurrentSuggestion] = useState(suggestion);
  const [state, setState] = useState<ItemState>(
    suggestion.status === "APPROVED"
      ? "approved"
      : suggestion.status === "REJECTED"
        ? "rejected"
        : "pending"
  );
  const [error, setError] = useState<string | null>(null);
  const [approvalResult, setApprovalResult] = useState<
    SuggestionApproveResponse["result"] | null
  >(null);
  const [draftModifications, setDraftModifications] = useState<
    SuggestionModifications | undefined
  >(undefined);
  const [lastAction, setLastAction] = useState<"approve" | "modify">("approve");

  useEffect(() => {
    setCurrentSuggestion(suggestion);
  }, [suggestion]);

  const displayedTitle =
    draftModifications?.title ??
    currentSuggestion.suggestedTitle ??
    currentSuggestion.title;
  const displayedDescription =
    draftModifications?.description ??
    currentSuggestion.suggestedDescription ??
    currentSuggestion.description ??
    "";
  const displayedPriority =
    draftModifications?.priority ??
    currentSuggestion.suggestedPriority ??
    "MEDIUM";
  const displayedDueDate =
    draftModifications?.dueDate === null
      ? null
      : (draftModifications?.dueDate ??
        currentSuggestion.suggestedDueDate ??
        null);
  const displayedAssigneeId =
    draftModifications?.assigneeId !== undefined
      ? draftModifications.assigneeId
      : (currentSuggestion.suggestedAssigneeLinearId ?? null);
  const displayedAssignee = useMemo(
    () =>
      teamMembers?.find(
        (member) =>
          (member.externalId ?? member.id) === displayedAssigneeId ||
          member.id === displayedAssigneeId
      ) ?? null,
    [displayedAssigneeId, teamMembers]
  );
  const stagedFieldLabels = useMemo(() => {
    if (!draftModifications) return [];

    return Object.keys(draftModifications).map((field) => {
      return getTaskFieldLabel(field);
    });
  }, [draftModifications]);

  const handleApprove = async (modifications?: SuggestionModifications) => {
    setState("executing");
    setError(null);
    setLastAction("approve");
    trackTicketAction("SUGGESTION_ACCEPTED", {
      suggestionId: currentSuggestion.id,
      meetingId: currentSuggestion.sourceMeetingId ?? undefined,
      integrationType:
        currentSuggestion.providerType?.toLowerCase() ?? undefined,
      hasModifications: Boolean(modifications),
    });

    try {
      const response = await onApprove(currentSuggestion.id, modifications);
      if (!response.result.success) {
        throw new Error(response.result.error || t("Failed to create task"));
      }

      setApprovalResult(response.result);
      setState("approved");
      setDraftModifications(undefined);

      if (response.result.externalTaskId) {
        const providerInfo = getTaskProviderDisplay(
          currentSuggestion.providerType
        );
        trackTicketAction(providerInfo.createdAction, {
          ticketId: response.result.externalTaskId,
          suggestionId: currentSuggestion.id,
          meetingId: currentSuggestion.sourceMeetingId ?? undefined,
          integrationType: providerInfo.analyticsKey,
        });
      }
    } catch (nextError) {
      setError(
        nextError instanceof Error ? nextError.message : t("Unknown error")
      );
      setState("pending");
    }
  };

  const handleModify = async (prompt: string) => {
    setState("executing");
    setError(null);
    setLastAction("modify");
    trackTicketAction("SUGGESTION_MODIFIED", {
      suggestionId: currentSuggestion.id,
      meetingId: currentSuggestion.sourceMeetingId ?? undefined,
      integrationType:
        currentSuggestion.providerType?.toLowerCase() ?? undefined,
    });

    try {
      const result = await onModify(currentSuggestion.id, prompt);
      if (!result.success) {
        throw new Error(result.error || t("Failed to update suggestion"));
      }

      if (result.clarification) {
        setError(result.clarification.message);
        setState("editing");
        return;
      }

      if (!result.suggestion) {
        throw new Error("Updated suggestion payload missing");
      }

      setCurrentSuggestion({
        ...result.suggestion,
        lastModifiedAt:
          result.suggestion.lastModifiedAt || new Date().toISOString(),
        lastModificationPrompt:
          result.suggestion.lastModificationPrompt || prompt,
      });
      setDraftModifications(undefined);
      setState("pending");
    } catch (nextError) {
      setError(
        nextError instanceof Error
          ? nextError.message
          : t("Failed to update suggestion")
      );
      setState("editing");
    }
  };

  const handleReject = async () => {
    setState("executing");
    setError(null);
    setLastAction("approve");
    trackTicketAction("SUGGESTION_REJECTED", {
      suggestionId: currentSuggestion.id,
      meetingId: currentSuggestion.sourceMeetingId ?? undefined,
      integrationType:
        currentSuggestion.providerType?.toLowerCase() ?? undefined,
    });

    try {
      const result = await onReject(currentSuggestion.id);
      if (!result.success) {
        throw new Error("Failed to reject suggestion");
      }

      setState("rejected");
    } catch (nextError) {
      setError(
        nextError instanceof Error ? nextError.message : t("Unknown error")
      );
      setState("pending");
    }
  };

  const providerName = getTaskProviderDisplay(
    currentSuggestion.providerType
  ).name;
  const assigneeName =
    displayedAssignee?.displayName ??
    displayedAssignee?.name ??
    currentSuggestion.suggestedAssigneeName;
  const dueValue = toDateValue(displayedDueDate);

  if (state === "approved") {
    return (
      <li className="flex min-w-0 items-center gap-2.5 border-b border-border px-3.5 py-2.5 text-small leading-5 last:border-b-0">
        <HugeiconsIcon
          icon={Tick02Icon}
          aria-hidden="true"
          className="size-4 shrink-0 text-success"
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-foreground">
            {displayedTitle}
          </span>
          <span className="block text-xs leading-4 text-chat-faint">
            Task created in {providerName}
          </span>
        </span>
        {approvalResult?.externalTaskKey && approvalResult.externalTaskUrl ? (
          <ChatCardLink href={approvalResult.externalTaskUrl}>
            {approvalResult.externalTaskKey}
          </ChatCardLink>
        ) : null}
      </li>
    );
  }

  if (state === "rejected") {
    return (
      <li className="flex min-w-0 items-center gap-2.5 border-b border-border px-3.5 py-2.5 text-small leading-5 opacity-60 last:border-b-0">
        <HugeiconsIcon
          icon={Cancel01Icon}
          aria-hidden="true"
          className="size-4 shrink-0 text-chat-faint"
        />
        <span
          dir="auto"
          className="min-w-0 flex-1 truncate text-muted-foreground line-through"
        >
          {displayedTitle}
        </span>
        <span className="shrink-0 text-xs text-chat-faint">
          {t("Dismissed")}
        </span>
      </li>
    );
  }

  if (state === "executing") {
    return (
      <li className="flex min-w-0 items-center gap-2.5 border-b border-border px-3.5 py-2.5 text-small leading-5 last:border-b-0">
        <ChatSpinner />
        <span dir="auto" className="min-w-0 flex-1 truncate text-foreground">
          {displayedTitle}
        </span>
        <span className="shrink-0 text-xs text-chat-faint">
          {lastAction === "modify"
            ? t("Updating suggestion…")
            : t("Creating task…")}
        </span>
      </li>
    );
  }

  const editing = state === "editing";

  return (
    <li className="border-b border-border px-3.5 py-3 last:border-b-0">
      <div className="flex min-w-0 items-start gap-3">
        <div className="min-w-0 flex-1">
          <p
            dir="auto"
            className="text-sm font-medium leading-[22px] text-foreground [overflow-wrap:anywhere]"
          >
            {displayedTitle}
          </p>
          {displayedDescription && !editing ? (
            <p
              dir="auto"
              className="mt-0.5 line-clamp-2 text-small leading-5 text-muted-foreground"
            >
              {displayedDescription}
            </p>
          ) : null}
          {currentSuggestion.sourceContext && !editing ? (
            <p
              dir="auto"
              className="mt-1.5 line-clamp-2 border-s-2 border-chat-border-strong ps-2 text-xs leading-4 text-chat-faint"
            >
              {currentSuggestion.sourceContext}
            </p>
          ) : null}
          <PropList className="mt-2">
            {displayedPriority && displayedPriority !== "MEDIUM" ? (
              <PropChip>{humanizeEnum(displayedPriority)}</PropChip>
            ) : null}
            {dueValue ? (
              <PropChip>{t("Due {date}", { date: dueValue })}</PropChip>
            ) : null}
            {assigneeName ? <PropChip>{assigneeName}</PropChip> : null}
            {stagedFieldLabels.map((label) => (
              <PropChip key={label} tone="changed">
                {t("{field} edited", { field: label })}
              </PropChip>
            ))}
          </PropList>
          {currentSuggestion.lastModifiedAt ? (
            <ChatCardMeta>
              {currentSuggestion.lastModificationPrompt
                ? t("Updated from your prompt: “{prompt}”", {
                    prompt: currentSuggestion.lastModificationPrompt,
                  })
                : t("Updated from your prompt")}
            </ChatCardMeta>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-small text-muted-foreground"
            onClick={handleReject}
          >
            {t("Reject")}
          </Button>
          <Button
            size="sm"
            className="h-7 px-2.5 text-small"
            onClick={() => handleApprove(draftModifications)}
          >
            {t("Approve")}
          </Button>
        </div>
      </div>

      <ChatCardDisclosure
        open={editing}
        onToggle={() => {
          setError(null);
          setState((current) =>
            current === "editing" ? "pending" : "editing"
          );
        }}
        className="mt-1.5"
      >
        {editing ? t("Hide details") : t("Edit details")}
      </ChatCardDisclosure>

      {editing ? (
        <div className="mt-2">
          <ChatSuggestionEditor
            suggestion={currentSuggestion}
            teamMembers={teamMembers}
            initialDraft={draftModifications}
            onModify={handleModify}
            onSaveDraft={(modifications) => {
              setDraftModifications(modifications);
              setError(null);
            }}
            onResetDraft={() => setDraftModifications(undefined)}
            onClose={() => setState("pending")}
          />
        </div>
      ) : null}

      {error ? (
        <ChatCardNotice tone="danger" role="alert">
          {error}
        </ChatCardNotice>
      ) : null}
    </li>
  );
}
