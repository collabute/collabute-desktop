import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  LinerIcon,
  PencilIcon,
  SparklesIcon,
} from "@hugeicons/core-free-icons";
import { useEffect, useRef, useState } from "react";
import type {
  LinearTeamMember,
  NormalizedTaskPriority,
  SuggestionModifications,
  TaskSuggestion,
} from "../../../shared/types";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { DatePicker } from "../ui/date-picker";

type EditorMode = "ai" | "manual";

interface SuggestionEditorPanelProps {
  suggestion: TaskSuggestion;
  teamMembers?: LinearTeamMember[];
  onModify: (prompt: string) => Promise<void>;
  onManualApprove: (
    modifications?: SuggestionModifications
  ) => Promise<void> | void;
  onClose: () => void;
  defaultMode?: EditorMode;
}

const PRIORITY_OPTIONS: NormalizedTaskPriority[] = [
  "NONE",
  "LOW",
  "MEDIUM",
  "HIGH",
  "URGENT",
];

export function SuggestionEditorPanel({
  suggestion,
  teamMembers,
  onModify,
  onManualApprove,
  onClose,
  defaultMode = "ai",
}: SuggestionEditorPanelProps) {
  const [mode, setMode] = useState<EditorMode>(defaultMode);
  const [prompt, setPrompt] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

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
  const [editAssigneeId, setEditAssigneeId] = useState<string | null>(
    suggestion.suggestedAssigneeLinearId || null
  );

  useEffect(() => {
    if (mode !== "ai") return;
    textareaRef.current?.focus();
  }, [mode]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || mode !== "ai") return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 120)}px`;
  }, [mode, prompt]);

  const handleModify = async () => {
    const trimmedPrompt = prompt.trim();
    if (!trimmedPrompt || isSubmitting) return;

    setIsSubmitting(true);
    setError(null);
    try {
      await onModify(trimmedPrompt);
      setPrompt("");
      onClose();
    } catch (nextError) {
      setError(
        nextError instanceof Error
          ? nextError.message
          : "Failed to update suggestion"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualApprove = async () => {
    if (isSubmitting) return;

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
    if (editAssigneeId !== (suggestion.suggestedAssigneeLinearId || null)) {
      modifications.assigneeId = editAssigneeId;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await onManualApprove(
        Object.keys(modifications).length > 0 ? modifications : undefined
      );
      onClose();
    } catch (nextError) {
      setError(
        nextError instanceof Error ? nextError.message : "Failed to create task"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mt-3 rounded-lg border border-border bg-muted/30 p-3">
      <div className="mb-3 flex items-center gap-2">
        <Button
          type="button"
          variant={mode === "ai" ? "default" : "outline"}
          size="xs"
          onClick={() => {
            setMode("ai");
            setError(null);
          }}
          disabled={isSubmitting}
        >
          <HugeiconsIcon icon={SparklesIcon} weight="fill" />
          AI edit
        </Button>
        <Button
          type="button"
          variant={mode === "manual" ? "default" : "outline"}
          size="xs"
          onClick={() => {
            setMode("manual");
            setError(null);
          }}
          disabled={isSubmitting}
        >
          <HugeiconsIcon icon={PencilIcon} />
          Edit fields
        </Button>
      </div>

      {mode === "ai" ? (
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-foreground">
              Tell AI what to change
            </label>
            <textarea
              ref={textareaRef}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              rows={1}
              placeholder="Shorten the title, remove the due date, and assign it to me."
              className={cn(
                "min-h-[44px] w-full resize-none rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors",
                "focus:border-ring"
              )}
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              The suggestion stays pending. You can review it again before
              approving.
            </p>
          </div>
          {error ? <p className="text-xs text-destructive">{error}</p> : null}
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleModify}
              disabled={isSubmitting || !prompt.trim()}
            >
              {isSubmitting ? (
                <HugeiconsIcon icon={LinerIcon} className="animate-spin" />
              ) : (
                <HugeiconsIcon icon={SparklesIcon} weight="fill" />
              )}
              Update suggestion
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-[11px] text-muted-foreground">
              Title
            </label>
            <input
              type="text"
              value={editTitle}
              onChange={(event) => setEditTitle(event.target.value)}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-ring"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-muted-foreground">
              Description
            </label>
            <textarea
              value={editDescription}
              onChange={(event) => setEditDescription(event.target.value)}
              rows={3}
              className="w-full resize-none rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-ring"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] text-muted-foreground">
                Priority
              </label>
              <select
                value={editPriority}
                onChange={(event) =>
                  setEditPriority(event.target.value as NormalizedTaskPriority)
                }
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-ring"
              >
                {PRIORITY_OPTIONS.map((priority) => (
                  <option key={priority} value={priority}>
                    {priority}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-muted-foreground">
                Due date
              </label>
              <DatePicker
                value={editDueDate ? editDueDate.split("T")[0] : undefined}
                onChange={(value) =>
                  setEditDueDate(value ? `${value}T00:00:00Z` : "")
                }
                placeholder="mm/dd/yyyy"
              />
            </div>
          </div>

          {teamMembers && teamMembers.length > 0 ? (
            <div>
              <label className="mb-1 block text-[11px] text-muted-foreground">
                Assignee
              </label>
              <select
                value={editAssigneeId || ""}
                onChange={(event) =>
                  setEditAssigneeId(event.target.value || null)
                }
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-ring"
              >
                <option value="">Unassigned</option>
                {teamMembers
                  .filter((member) => member.active)
                  .map((member) => (
                    <option
                      key={member.externalId ?? member.id}
                      value={member.externalId ?? member.id}
                    >
                      {member.displayName || member.name}
                    </option>
                  ))}
              </select>
            </div>
          ) : null}

          {error ? <p className="text-xs text-destructive">{error}</p> : null}
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleManualApprove}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <HugeiconsIcon icon={LinerIcon} className="animate-spin" />
              ) : (
                <HugeiconsIcon icon={PencilIcon} />
              )}
              Save & approve
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
