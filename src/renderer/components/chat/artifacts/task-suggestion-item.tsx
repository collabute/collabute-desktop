import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Cancel01Icon,
  CheckListIcon,
  Refresh01Icon,
  LinerIcon,
  NineCircleIcon,
  SparklesIcon,
  SquareArrowUp01Icon,
} from "@hugeicons/core-free-icons";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import type {
  TaskSuggestion,
  SuggestionModifications,
  SuggestionApproveResponse,
  SuggestionModifyResponse,
  LinearTeamMember,
} from "../../../../shared/types";
import { cn } from "../../../lib/utils";
import { trackTicketAction } from "../../../lib/analytics/helpers";
import { SuggestionEditorPanel } from "../../tasks/suggestion-editor-panel";

type ItemState =
  | "pending"
  | "editing"
  | "executing"
  | "approved"
  | "rejected"
  | "error";

interface TaskSuggestionItemProps {
  suggestion: TaskSuggestion;
  teamMembers?: LinearTeamMember[];
  onApprove: (
    id: string,
    modifications?: SuggestionModifications
  ) => Promise<SuggestionApproveResponse>;
  onModify: (id: string, prompt: string) => Promise<SuggestionModifyResponse>;
  onReject: (id: string) => Promise<{ success: boolean }>;
}

export function TaskSuggestionItem({
  suggestion,
  teamMembers,
  onApprove,
  onModify,
  onReject,
}: TaskSuggestionItemProps) {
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
  const [lastAction, setLastAction] = useState<"approve" | "modify">("approve");

  useEffect(() => {
    setCurrentSuggestion(suggestion);
  }, [suggestion]);

  const formatDate = (dateStr: string | null): string => {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  const handleApprove = async (modifications?: SuggestionModifications) => {
    setState("executing");
    setError(null);
    setLastAction("approve");
    trackTicketAction("SUGGESTION_ACCEPTED", {
      suggestionId: currentSuggestion.id,
      meetingId: currentSuggestion.sourceMeetingId ?? undefined,
      integrationType:
        currentSuggestion.providerType?.toLowerCase() ?? undefined,
      hasModifications: !!modifications,
    });
    try {
      const result = await onApprove(currentSuggestion.id, modifications);
      if (result.result.success) {
        setApprovalResult(result.result);
        setState("approved");
        // Track ticket creation
        if (result.result.externalTaskId) {
          trackTicketAction("CREATED_LINEAR", {
            ticketId: result.result.externalTaskId,
            suggestionId: currentSuggestion.id,
            meetingId: currentSuggestion.sourceMeetingId ?? undefined,
            integrationType: "linear",
          });
        }
      } else {
        setError(result.result.error || "Failed to create task");
        setState("error");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      setState("error");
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      setState("error");
    }
  };

  const handleModify = async (prompt: string) => {
    trackTicketAction("SUGGESTION_MODIFIED", {
      suggestionId: currentSuggestion.id,
      meetingId: currentSuggestion.sourceMeetingId ?? undefined,
      integrationType:
        currentSuggestion.providerType?.toLowerCase() ?? undefined,
    });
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
    setError(null);
    setState("pending");
  };

  // Approved state
  if (state === "approved") {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="flex items-center gap-3 px-3 py-2.5 bg-emerald-900/20 border border-emerald-800/50 rounded-lg"
      >
        <HugeiconsIcon
          icon={CheckListIcon}
          className="shrink-0 text-success transition-colors"
        />
        <span className="text-sm text-foreground truncate flex-1">
          {currentSuggestion.suggestedTitle || currentSuggestion.title}
        </span>
        {approvalResult?.externalTaskKey && (
          <a
            href={approvalResult.externalTaskUrl || "#"}
            onClick={(e) => {
              e.preventDefault();
              if (approvalResult.externalTaskUrl) {
                window.collabute.shell.openExternal(
                  approvalResult.externalTaskUrl
                );
              }
            }}
            className="flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 transition-colors"
          >
            {approvalResult.externalTaskKey}
            <HugeiconsIcon
              icon={SquareArrowUp01Icon}
              className="shrink-0 transition-colors"
            />
          </a>
        )}
      </motion.div>
    );
  }

  // Rejected state
  if (state === "rejected") {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.6 }}
        className="flex items-center gap-3 px-3 py-2.5 bg-muted/40 border border-border/60 rounded-lg"
      >
        <HugeiconsIcon
          icon={Cancel01Icon}
          className="shrink-0 text-muted-foreground transition-colors"
        />
        <span className="text-sm text-muted-foreground line-through truncate flex-1">
          {currentSuggestion.suggestedTitle || currentSuggestion.title}
        </span>
        <span className="text-xs text-muted-foreground">Dismissed</span>
      </motion.div>
    );
  }

  // Error state
  if (state === "error") {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="px-3 py-3 bg-red-900/20 border border-red-800/50 rounded-lg"
      >
        <div className="flex items-start gap-2 mb-2">
          <HugeiconsIcon
            icon={NineCircleIcon}
            className="shrink-0 text-destructive transition-colors mt-0.5"
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm text-foreground truncate">
              {currentSuggestion.suggestedTitle || currentSuggestion.title}
            </p>
            <p className="text-xs text-red-400 mt-1">{error}</p>
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() =>
              lastAction === "modify" ? setState("editing") : handleApprove()
            }
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-400 hover:text-red-300 bg-red-900/30 hover:bg-red-900/50 rounded transition-colors"
          >
            <HugeiconsIcon
              icon={Refresh01Icon}
              className="shrink-0 transition-colors"
            />
            {lastAction === "modify" ? "Try again" : "Retry"}
          </button>
        </div>
      </motion.div>
    );
  }

  // Executing state
  if (state === "executing") {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="flex items-center gap-3 px-3 py-3 bg-card border border-border rounded-lg"
      >
        <HugeiconsIcon
          icon={LinerIcon}
          className="animate-spin shrink-0 transition-colors"
        />
        <span className="text-sm text-muted-foreground">
          {lastAction === "modify"
            ? "Updating suggestion..."
            : "Creating task..."}
        </span>
      </motion.div>
    );
  }

  // Editing state
  if (state === "editing") {
    return (
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: "auto" }}
        className="px-3 py-3 bg-card border border-border rounded-lg"
      >
        <SuggestionEditorPanel
          suggestion={currentSuggestion}
          teamMembers={teamMembers}
          onModify={handleModify}
          onManualApprove={handleApprove}
          onClose={() => {
            setError(null);
            setState("pending");
          }}
        />
      </motion.div>
    );
  }

  // Pending state (default)
  const priority = currentSuggestion.suggestedPriority || "MEDIUM";
  const priorityStyle = {
    NONE: { bg: "bg-muted", text: "text-muted-foreground" },
    LOW: { bg: "bg-sky-900/50", text: "text-sky-400" },
    MEDIUM: { bg: "bg-accent/10", text: "text-accent" },
    HIGH: { bg: "bg-orange-900/50", text: "text-orange-400" },
    URGENT: { bg: "bg-red-900/50", text: "text-red-400" },
  }[priority];

  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      className="px-3 py-3 bg-card border border-border rounded-lg hover:border-ring/30 transition-colors"
    >
      {/* Header: Title + Priority */}
      <div className="flex items-start gap-2 mb-1.5">
        <p className="text-sm font-medium text-foreground flex-1">
          {currentSuggestion.suggestedTitle || currentSuggestion.title}
        </p>
        <span
          className={cn(
            "px-1.5 py-0.5 text-[10px] font-medium rounded shrink-0",
            priorityStyle.bg,
            priorityStyle.text
          )}
        >
          {priority}
        </span>
      </div>

      {/* Description */}
      {(currentSuggestion.suggestedDescription ||
        currentSuggestion.description) && (
        <p className="text-xs text-muted-foreground mb-2 line-clamp-2">
          {currentSuggestion.suggestedDescription ||
            currentSuggestion.description}
        </p>
      )}

      {/* Meta: Due date, Confidence, Source */}
      <div className="flex items-center gap-3 text-[11px] text-muted-foreground mb-3">
        {currentSuggestion.suggestedDueDate && (
          <span>Due: {formatDate(currentSuggestion.suggestedDueDate)}</span>
        )}
        <span>
          {Math.round(currentSuggestion.confidence * 100)}% confidence
        </span>
      </div>

      {/* Source context */}
      {currentSuggestion.lastModifiedAt ? (
        <div className="mb-3 rounded-md border border-primary/20 bg-primary/5 px-2.5 py-2">
          <div className="flex items-center gap-1 text-[11px] font-medium text-primary">
            <HugeiconsIcon icon={SparklesIcon} size={11} weight="fill" />
            Updated from your prompt
          </div>
          {currentSuggestion.lastModificationPrompt ? (
            <p className="mt-1 text-[11px] text-muted-foreground">
              "{currentSuggestion.lastModificationPrompt}"
            </p>
          ) : null}
        </div>
      ) : null}
      {currentSuggestion.sourceContext && (
        <p className="text-[11px] text-muted-foreground italic mb-3 line-clamp-1">
          "{currentSuggestion.sourceContext}"
        </p>
      )}

      {/* Actions */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => handleApprove()}
          className="px-3 py-1.5 text-xs font-medium text-white bg-amber-600 hover:bg-amber-500 rounded transition-colors"
        >
          Approve
        </button>
        <button
          type="button"
          onClick={() => setState("editing")}
          className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-foreground bg-muted hover:bg-muted/80 rounded transition-colors"
        >
          <HugeiconsIcon
            icon={SparklesIcon}
            className="shrink-0 transition-colors"
            weight="fill"
          />
          Edit
        </button>
        <button
          type="button"
          onClick={handleReject}
          className="px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          Reject
        </button>
      </div>
    </motion.div>
  );
}
