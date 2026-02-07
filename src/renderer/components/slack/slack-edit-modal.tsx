import { useState } from "react";
import { XIcon, PaperPlaneTiltIcon, ArrowsClockwiseIcon } from "@phosphor-icons/react";
import { Button } from "../ui/button";
import type { SlackSuggestion } from "../../../shared/types";
import { useEditSlackSuggestion } from "../../hooks/use-slack-queries";

interface SlackEditModalProps {
  suggestion: SlackSuggestion;
  onClose: () => void;
}

export function SlackEditModal({ suggestion, onClose }: SlackEditModalProps) {
  const [message, setMessage] = useState(suggestion.message);
  const editSuggestion = useEditSlackSuggestion();

  const handleSend = () => {
    editSuggestion.mutate(
      { suggestionId: suggestion.id, edits: { message } },
      { onSuccess: onClose }
    );
  };

  const hasChanges = message !== suggestion.message;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative w-full max-w-lg mx-4 bg-card border border-border rounded-lg shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div>
            <h2 className="text-sm font-medium text-foreground">
              Edit Slack Message
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              To {suggestion.recipientType === "channel" ? "#" : "@"}
              {suggestion.recipientName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <XIcon size={16} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4">
          <label className="block text-xs font-medium text-muted-foreground mb-2">
            Message
          </label>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full h-32 px-3 py-2 text-sm bg-background border border-border rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-primary/50"
            placeholder="Enter your message..."
          />

          <div className="mt-3 text-xs text-muted-foreground">
            <span className="font-medium">Original context:</span>{" "}
            {suggestion.contextType}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 p-4 border-t border-border bg-muted/30">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="default"
            size="sm"
            onClick={handleSend}
            disabled={!message.trim() || editSuggestion.isPending}
            className="gap-1.5"
          >
            {editSuggestion.isPending ? (
              <ArrowsClockwiseIcon size={14} className="animate-spin" />
            ) : (
              <PaperPlaneTiltIcon size={14} weight="fill" />
            )}
            {hasChanges ? "Send Edited" : "Send"}
          </Button>
        </div>
      </div>
    </div>
  );
}
