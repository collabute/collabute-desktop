import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Cancel01Icon,
  CheckListIcon,
  LinerIcon,
  NineCircleIcon,
  PencilIcon,
  SparklesIcon,
  SquareArrowUp01Icon,
} from "@hugeicons/core-free-icons";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import type {
  LinearTeamMember,
  SuggestionApproveResponse,
  SuggestionModifications,
  SuggestionModifyResponse,
  TaskSuggestion,
} from "../../../../shared/types";
import { getTaskProviderDisplay } from "../../../lib/task-provider-display";
import { trackTicketAction } from "../../../lib/analytics/helpers";
import {
  AssigneeChip,
  DescriptionChip,
  DueDateChip,
  LinearMetaChip,
  PriorityChip,
  WarningChip,
} from "./linear-review-primitives";
import { ChatSuggestionEditor } from "./chat-suggestion-editor";
import { Button } from "../../ui/button";

type ItemState = "pending" | "editing" | "executing" | "approved" | "rejected";

function toDateValue(value?: string | null): string | null {
  if (!value) return null;
  return value;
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
      if (field === "dueDate") return "Due date";
      if (field === "assigneeId") return "Assignee";
      return field[0]?.toUpperCase() + field.slice(1);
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
        throw new Error(response.result.error || "Failed to create task");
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
        nextError instanceof Error ? nextError.message : "Unknown error"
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
      if (!result.success || !result.suggestion) {
        throw new Error(result.error || "Failed to update suggestion");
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
          : "Failed to update suggestion"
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
        nextError instanceof Error ? nextError.message : "Unknown error"
      );
      setState("pending");
    }
  };

  if (state === "approved") {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="rounded-[18px] border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-3"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-emerald-500/25 bg-emerald-500/15 text-emerald-300">
            <HugeiconsIcon icon={CheckListIcon} size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">
              {displayedTitle}
            </p>
            <p className="mt-1 text-xs text-emerald-200/90">
              Task created in{" "}
              {getTaskProviderDisplay(currentSuggestion.providerType).name}
            </p>
          </div>
          {approvalResult?.externalTaskKey && approvalResult.externalTaskUrl ? (
            <Button
              variant="ghost"
              size="xs"
              className="rounded-full text-emerald-200"
              onClick={() =>
                window.collabute.shell.openExternal(
                  approvalResult.externalTaskUrl!
                )
              }
            >
              {approvalResult.externalTaskKey}
              <HugeiconsIcon icon={SquareArrowUp01Icon} />
            </Button>
          ) : null}
        </div>
      </motion.div>
    );
  }

  if (state === "rejected") {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.7 }}
        className="rounded-[18px] border border-border/60 bg-muted/25 px-3.5 py-3"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border/60 bg-background/70 text-muted-foreground">
            <HugeiconsIcon icon={Cancel01Icon} size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-muted-foreground line-through">
              {displayedTitle}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Dismissed</p>
          </div>
        </div>
      </motion.div>
    );
  }

  if (state === "executing") {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="rounded-[18px] border border-border/70 bg-card/95 px-3.5 py-3"
      >
        <div className="flex items-center gap-3">
          <HugeiconsIcon icon={LinerIcon} className="animate-spin shrink-0" />
          <span className="text-sm text-muted-foreground">
            {lastAction === "modify"
              ? "Updating suggestion..."
              : "Creating task..."}
          </span>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="overflow-hidden rounded-[20px] border border-border/70 bg-card/95 shadow-[0_12px_36px_rgba(0,0,0,0.1)]"
    >
      <div className="space-y-3 px-3.5 py-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground/80">
              {getTaskProviderDisplay(currentSuggestion.providerType).name}{" "}
              suggestion
            </p>
            <p className="truncate text-sm font-semibold text-foreground">
              {displayedTitle}
            </p>
          </div>
          <LinearMetaChip tone="accent">
            {Math.round(currentSuggestion.confidence * 100)}% confidence
          </LinearMetaChip>
        </div>

        {displayedDescription ? (
          <p className="text-xs leading-5 text-muted-foreground">
            {displayedDescription}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <PriorityChip priority={displayedPriority} />
          <DueDateChip dueDate={toDateValue(displayedDueDate)} />
          <AssigneeChip
            name={
              displayedAssignee?.displayName ??
              displayedAssignee?.name ??
              currentSuggestion.suggestedAssigneeName
            }
            email={displayedAssignee?.email}
            avatarUrl={displayedAssignee?.avatarUrl}
          />
          <DescriptionChip hasDescription={Boolean(displayedDescription)} />
          {stagedFieldLabels.map((label) => (
            <WarningChip key={label}>{label} staged</WarningChip>
          ))}
        </div>

        {currentSuggestion.lastModifiedAt ? (
          <div className="rounded-[18px] border border-accent/20 bg-accent/5 px-3 py-2.5">
            <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.12em] text-accent">
              <HugeiconsIcon icon={SparklesIcon} size={12} />
              Updated from your prompt
            </div>
            {currentSuggestion.lastModificationPrompt ? (
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                "{currentSuggestion.lastModificationPrompt}"
              </p>
            ) : null}
          </div>
        ) : null}

        {currentSuggestion.sourceContext ? (
          <p className="text-[11px] italic leading-5 text-muted-foreground">
            "{currentSuggestion.sourceContext}"
          </p>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-destructive/25 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <div className="flex items-center gap-2">
              <HugeiconsIcon icon={NineCircleIcon} size={14} />
              <span>{error}</span>
            </div>
          </div>
        ) : null}

        {state === "editing" ? (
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
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border/60 bg-background/70 px-3.5 py-3">
        <div className="text-[11px] text-muted-foreground">
          {draftModifications
            ? "Manual edits are staged locally. Approval will use this draft."
            : "Edit first if you want to adjust the draft before approval."}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="rounded-full text-muted-foreground"
            onClick={handleReject}
          >
            Reject
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => {
              setError(null);
              setState((current) =>
                current === "editing" ? "pending" : "editing"
              );
            }}
          >
            <HugeiconsIcon icon={PencilIcon} />
            {state === "editing" ? "Close editor" : "Edit"}
          </Button>
          <Button
            size="sm"
            className="rounded-full"
            onClick={() => handleApprove(draftModifications)}
          >
            <HugeiconsIcon icon={CheckListIcon} />
            Approve
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
