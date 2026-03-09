import { motion } from "framer-motion";
import { ListChecksIcon } from "@phosphor-icons/react";
import type {
  TaskSuggestion,
  SuggestionModifications,
  SuggestionApproveResponse,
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
}

export function TaskSuggestionsCard({
  suggestions,
  meetingTitle,
  teamMembers,
  onApprove,
  onReject,
}: TaskSuggestionsCardProps) {
  // Default handlers that return error if not provided
  const handleApprove =
    onApprove ||
    (async () => ({
      result: { success: false, error: "Approval not configured" },
    }));

  const handleReject = onReject || (async () => ({ success: false }));

  if (suggestions.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="bg-card rounded-xl p-4 border border-border"
      >
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
          <ListChecksIcon className="shrink-0 transition-colors" />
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
      className="bg-card rounded-xl p-4 border border-border"
    >
      {/* Header */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
        <ListChecksIcon className="shrink-0 transition-colors" />
        <span className="truncate">{headerText}</span>
        <span className="ml-auto bg-muted px-1.5 py-0.5 rounded text-muted-foreground shrink-0">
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
              onReject={handleReject}
            />
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
