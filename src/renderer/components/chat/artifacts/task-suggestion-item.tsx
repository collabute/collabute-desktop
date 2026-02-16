import { useState } from "react";
import { motion } from "framer-motion";
import {
  CheckIcon,
  XIcon,
  PencilSimpleIcon,
  SpinnerIcon,
  ArrowSquareOutIcon,
  WarningCircleIcon,
  ArrowCounterClockwiseIcon,
} from "@phosphor-icons/react";
import type {
  TaskSuggestion,
  SuggestionModifications,
  SuggestionApproveResponse,
  NormalizedTaskPriority,
  LinearTeamMember,
} from "../../../../shared/types";
import { cn } from "../../../lib/utils";
import { trackTicketAction } from "../../../lib/analytics/helpers";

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
  onReject: (id: string) => Promise<{ success: boolean }>;
}

const PRIORITY_STYLES: Record<
  NormalizedTaskPriority,
  { bg: string; text: string }
> = {
  NONE: { bg: "bg-muted", text: "text-muted-foreground" },
  LOW: { bg: "bg-sky-900/50", text: "text-sky-400" },
  MEDIUM: { bg: "bg-accent/10", text: "text-accent" },
  HIGH: { bg: "bg-orange-900/50", text: "text-orange-400" },
  URGENT: { bg: "bg-red-900/50", text: "text-red-400" },
};

const PRIORITY_OPTIONS: NormalizedTaskPriority[] = [
  "NONE",
  "LOW",
  "MEDIUM",
  "HIGH",
  "URGENT",
];

export function TaskSuggestionItem({
  suggestion,
  teamMembers,
  onApprove,
  onReject,
}: TaskSuggestionItemProps) {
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

  // Edit form state
  const [editTitle, setEditTitle] = useState(
    suggestion.suggestedTitle || suggestion.title
  );
  const [editDescription, setEditDescription] = useState(
    suggestion.suggestedDescription || suggestion.description || ""
  );
  const [editPriority, setEditPriority] = useState<NormalizedTaskPriority>(
    suggestion.suggestedPriority || "MEDIUM"
  );
  const [editDueDate, setEditDueDate] = useState(
    suggestion.suggestedDueDate || ""
  );
  const [editAssigneeId, setEditAssigneeId] = useState<string | null>(null);

  const priority = suggestion.suggestedPriority || "MEDIUM";
  const priorityStyle = PRIORITY_STYLES[priority];

  const formatDate = (dateStr: string | null): string => {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  const handleApprove = async (modifications?: SuggestionModifications) => {
    setState("executing");
    setError(null);
    trackTicketAction("SUGGESTION_ACCEPTED", {
      suggestionId: suggestion.id,
      meetingId: suggestion.sourceMeetingId ?? undefined,
      integrationType: suggestion.providerType?.toLowerCase() ?? undefined,
      hasModifications: !!modifications,
    });
    try {
      const result = await onApprove(suggestion.id, modifications);
      if (result.result.success) {
        setApprovalResult(result.result);
        setState("approved");
        // Track ticket creation
        if (result.result.externalTaskId) {
          trackTicketAction("CREATED_LINEAR", {
            ticketId: result.result.externalTaskId,
            suggestionId: suggestion.id,
            meetingId: suggestion.sourceMeetingId ?? undefined,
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
    trackTicketAction("SUGGESTION_REJECTED", {
      suggestionId: suggestion.id,
      meetingId: suggestion.sourceMeetingId ?? undefined,
      integrationType: suggestion.providerType?.toLowerCase() ?? undefined,
    });
    try {
      await onReject(suggestion.id);
      setState("rejected");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      setState("error");
    }
  };

  const handleSaveAndApprove = () => {
    const modifications: SuggestionModifications = {};
    if (editTitle !== (suggestion.suggestedTitle || suggestion.title)) {
      modifications.title = editTitle;
    }
    if (
      editDescription !==
      (suggestion.suggestedDescription || suggestion.description || "")
    ) {
      modifications.description = editDescription;
    }
    if (editPriority !== (suggestion.suggestedPriority || "MEDIUM")) {
      modifications.priority = editPriority;
    }
    if (editDueDate !== (suggestion.suggestedDueDate || "")) {
      modifications.dueDate = editDueDate || null;
    }
    if (editAssigneeId) {
      modifications.assigneeId = editAssigneeId;
    }
    handleApprove(
      Object.keys(modifications).length > 0 ? modifications : undefined
    );
  };

  // Approved state
  if (state === "approved") {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="flex items-center gap-3 px-3 py-2.5 bg-emerald-900/20 border border-emerald-800/50 rounded-lg"
      >
        <CheckIcon
          weight="fill"
          className="w-4 h-4 text-emerald-400 shrink-0"
        />
        <span className="text-sm text-foreground truncate flex-1">
          {suggestion.suggestedTitle || suggestion.title}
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
            <ArrowSquareOutIcon weight="fill" className="w-3 h-3" />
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
        <XIcon
          weight="fill"
          className="w-4 h-4 text-muted-foreground shrink-0"
        />
        <span className="text-sm text-muted-foreground line-through truncate flex-1">
          {suggestion.suggestedTitle || suggestion.title}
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
          <WarningCircleIcon
            weight="fill"
            className="w-4 h-4 text-red-400 shrink-0 mt-0.5"
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm text-foreground truncate">
              {suggestion.suggestedTitle || suggestion.title}
            </p>
            <p className="text-xs text-red-400 mt-1">{error}</p>
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => handleApprove()}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-400 hover:text-red-300 bg-red-900/30 hover:bg-red-900/50 rounded transition-colors"
          >
            <ArrowCounterClockwiseIcon weight="fill" className="w-3 h-3" />
            Retry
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
        <SpinnerIcon
          weight="fill"
          className="w-4 h-4 text-accent animate-spin shrink-0"
        />
        <span className="text-sm text-muted-foreground">Creating task...</span>
      </motion.div>
    );
  }

  // Editing state
  if (state === "editing") {
    return (
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: "auto" }}
        className="px-3 py-3 bg-card border border-border rounded-lg space-y-3"
      >
        {/* Title */}
        <div>
          <label className="block text-xs text-muted-foreground mb-1">
            Title
          </label>
          <input
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            className="w-full px-2.5 py-1.5 text-sm bg-muted border border-border rounded text-foreground focus:outline-none focus:border-accent"
          />
        </div>

        {/* Description */}
        <div>
          <label className="block text-xs text-muted-foreground mb-1">
            Description
          </label>
          <textarea
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
            rows={2}
            className="w-full px-2.5 py-1.5 text-sm bg-muted border border-border rounded text-foreground focus:outline-none focus:border-amber-600 resize-none"
          />
        </div>

        {/* Priority & Due Date row */}
        <div className="flex gap-3">
          <div className="flex-1">
            <label className="block text-xs text-muted-foreground mb-1">
              Priority
            </label>
            <select
              value={editPriority}
              onChange={(e) =>
                setEditPriority(e.target.value as NormalizedTaskPriority)
              }
              className="w-full px-2.5 py-1.5 text-sm bg-muted border border-border rounded text-foreground focus:outline-none focus:border-accent"
            >
              {PRIORITY_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div className="flex-1">
            <label className="block text-xs text-muted-foreground mb-1">
              Due Date
            </label>
            <input
              type="date"
              value={editDueDate ? editDueDate.split("T")[0] : ""}
              onChange={(e) =>
                setEditDueDate(
                  e.target.value ? `${e.target.value}T00:00:00Z` : ""
                )
              }
              className="w-full px-2.5 py-1.5 text-sm bg-muted border border-border rounded text-foreground focus:outline-none focus:border-accent"
            />
          </div>
        </div>

        {/* Assignee */}
        {teamMembers && teamMembers.length > 0 && (
          <div>
            <label className="block text-xs text-muted-foreground mb-1">
              Assignee
            </label>
            <select
              value={editAssigneeId || ""}
              onChange={(e) => setEditAssigneeId(e.target.value || null)}
              className="w-full px-2.5 py-1.5 text-sm bg-muted border border-border rounded text-foreground focus:outline-none focus:border-accent"
            >
              <option value="">Unassigned</option>
              {teamMembers
                .filter((m) => m.active)
                .map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.displayName || member.name}
                  </option>
                ))}
            </select>
          </div>
        )}

        {/* Actions */}
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => setState("pending")}
            className="px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSaveAndApprove}
            className="px-3 py-1.5 text-xs font-medium text-white bg-accent hover:bg-accent/90 rounded transition-colors"
          >
            Save & Approve
          </button>
        </div>
      </motion.div>
    );
  }

  // Pending state (default)
  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      className="px-3 py-3 bg-card border border-border rounded-lg hover:border-ring/30 transition-colors"
    >
      {/* Header: Title + Priority */}
      <div className="flex items-start gap-2 mb-1.5">
        <p className="text-sm font-medium text-foreground flex-1">
          {suggestion.suggestedTitle || suggestion.title}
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
      {(suggestion.suggestedDescription || suggestion.description) && (
        <p className="text-xs text-muted-foreground mb-2 line-clamp-2">
          {suggestion.suggestedDescription || suggestion.description}
        </p>
      )}

      {/* Meta: Due date, Confidence, Source */}
      <div className="flex items-center gap-3 text-[11px] text-muted-foreground mb-3">
        {suggestion.suggestedDueDate && (
          <span>Due: {formatDate(suggestion.suggestedDueDate)}</span>
        )}
        <span>{Math.round(suggestion.confidence * 100)}% confidence</span>
      </div>

      {/* Source context */}
      {suggestion.sourceContext && (
        <p className="text-[11px] text-muted-foreground italic mb-3 line-clamp-1">
          "{suggestion.sourceContext}"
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
          <PencilSimpleIcon weight="fill" className="w-3 h-3" />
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
