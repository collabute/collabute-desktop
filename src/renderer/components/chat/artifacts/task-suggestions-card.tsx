import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { CheckCircle } from "@hugeicons/core-free-icons";
import { motion } from "framer-motion";
import type {
  TaskSuggestion,
  SuggestionModifications,
  SuggestionApproveResponse,
  SuggestionModifyResponse,
  LinearTeamMember,
} from "../../../../shared/types";
import { TaskSuggestionItem } from "./task-suggestion-item";

interface TaskSuggestionsCardProps {
  suggestions: TaskSuggestion[];
  meetingTitle: string | null;
  teamMembers?: LinearTeamMember[];
  onApprove?: (
    id: string,
    modifications?: SuggestionModifications
  ) => Promise<SuggestionApproveResponse>;
  onReject?: (id: string) => Promise<{ success: boolean }>;
  onModify?: (id: string, prompt: string) => Promise<SuggestionModifyResponse>;
}

export function TaskSuggestionsCard({
  suggestions,
  meetingTitle,
  teamMembers,
  onApprove,
  onReject,
  onModify,
}: TaskSuggestionsCardProps) {
  // Default handlers that return error if not provided
  const handleApprove =
    onApprove ||
    (async () => ({
      result: { success: false, error: "Approval not configured" },
    }));

  const handleReject = onReject || (async () => ({ success: false }));
  const handleModify =
    onModify ||
    (async () => ({
      success: false,
      error: "Modify not configured",
    }));

  if (suggestions.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="rounded-xl border border-border bg-card p-4"
      >
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
          <HugeiconsIcon
            icon={CheckCircle}
            className="shrink-0 transition-colors"
          />
          <span>Action Items</span>
        </div>
        <p className="text-sm text-muted-foreground">No action items found.</p>
      </motion.div>
    );
  }

  const headerText = meetingTitle
    ? `${suggestions.length} action item${suggestions.length !== 1 ? "s" : ""} from "${meetingTitle}"`
    : `${suggestions.length} action item${suggestions.length !== 1 ? "s" : ""}`;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="rounded-xl border border-border bg-card p-4"
    >
      {/* Header */}
      <div className="mb-4 flex items-center gap-2 text-xs text-muted-foreground">
        <HugeiconsIcon
          icon={CheckCircle}
          className="shrink-0 transition-colors"
        />
        <span className="truncate font-medium">{headerText}</span>
        <span className="ml-auto h-5 shrink-0 rounded border border-border/70 bg-muted/35 px-2 py-0 text-[10px] font-medium text-muted-foreground">
          {suggestions.length}
        </span>
      </div>

      {/* Suggestions list */}
      <div className="space-y-2">
        {suggestions.map((suggestion, index) => (
          <motion.div
            key={suggestion.id}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.2, delay: index * 0.05 }}
          >
            <TaskSuggestionItem
              suggestion={suggestion}
              teamMembers={teamMembers}
              onApprove={handleApprove}
              onModify={handleModify}
              onReject={handleReject}
            />
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
