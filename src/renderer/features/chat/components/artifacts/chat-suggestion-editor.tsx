import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { PencilIcon, Refresh01Icon, SparklesIcon } from "@hugeicons/core-free-icons";
import { useEffect, useMemo, useState } from "react";
import type {
  LinearTeamMember,
  NormalizedTaskPriority,
  SuggestionModifications,
  TaskSuggestion,
} from "@shared/types";
import { cn } from "@renderer/lib/utils";
import { LINEAR_PRIORITY_OPTIONS, toDateInputValue } from "@renderer/features/tasks/lib/linear-task-review";
import { Button } from "@renderer/components/ui/button";
import { DatePicker } from "@renderer/components/ui/date-picker";
import { Input } from "@renderer/components/ui/input";
import { LinearAssigneePicker } from "@renderer/features/tasks/components/linear-assignee-picker";
import { Textarea } from "@renderer/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";

interface ChatSuggestionEditorProps {
  suggestion: TaskSuggestion;
  teamMembers?: LinearTeamMember[];
  initialDraft?: SuggestionModifications;
  onModify: (prompt: string) => Promise<void>;
  onSaveDraft: (modifications?: SuggestionModifications) => void;
  onResetDraft: () => void;
  onClose: () => void;
}

function getBaseSuggestionValues(suggestion: TaskSuggestion) {
  return {
    title: suggestion.suggestedTitle || suggestion.title,
    description: suggestion.suggestedDescription || suggestion.description || "",
    priority: (suggestion.suggestedPriority || "MEDIUM") as NormalizedTaskPriority,
    dueDate: toDateInputValue(suggestion.suggestedDueDate || ""),
    assigneeId: suggestion.suggestedAssigneeLinearId || null,
  };
}

export function ChatSuggestionEditor({
  suggestion,
  teamMembers = [],
  initialDraft,
  onModify,
  onSaveDraft,
  onResetDraft,
  onClose,
}: ChatSuggestionEditorProps) {
  const baseValues = useMemo(() => getBaseSuggestionValues(suggestion), [suggestion]);
  const [aiPrompt, setAiPrompt] = useState("");
  const [isAiSubmitting, setIsAiSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState(initialDraft?.title ?? baseValues.title);
  const [editDescription, setEditDescription] = useState(
    initialDraft?.description ?? baseValues.description
  );
  const [editPriority, setEditPriority] = useState<NormalizedTaskPriority>(
    initialDraft?.priority ?? baseValues.priority
  );
  const [editDueDate, setEditDueDate] = useState(
    initialDraft?.dueDate ? toDateInputValue(initialDraft.dueDate) : baseValues.dueDate
  );
  const [editAssigneeId, setEditAssigneeId] = useState<string | null>(
    initialDraft?.assigneeId ?? baseValues.assigneeId
  );

  useEffect(() => {
    setEditTitle(initialDraft?.title ?? baseValues.title);
    setEditDescription(initialDraft?.description ?? baseValues.description);
    setEditPriority(initialDraft?.priority ?? baseValues.priority);
    setEditDueDate(
      initialDraft?.dueDate ? toDateInputValue(initialDraft.dueDate) : baseValues.dueDate
    );
    setEditAssigneeId(initialDraft?.assigneeId ?? baseValues.assigneeId);
  }, [baseValues, initialDraft]);

  const buildDraft = (): SuggestionModifications | undefined => {
    const draft: SuggestionModifications = {};

    if (editTitle !== baseValues.title) {
      draft.title = editTitle;
    }
    if (editDescription !== baseValues.description) {
      draft.description = editDescription;
    }
    if (editPriority !== baseValues.priority) {
      draft.priority = editPriority;
    }
    if (editDueDate !== baseValues.dueDate) {
      draft.dueDate = editDueDate ? `${editDueDate}T00:00:00Z` : null;
    }
    if (editAssigneeId !== baseValues.assigneeId) {
      draft.assigneeId = editAssigneeId;
    }

    return Object.keys(draft).length > 0 ? draft : undefined;
  };

  const handleAiModify = async () => {
    const prompt = aiPrompt.trim();
    if (!prompt || isAiSubmitting) return;

    setIsAiSubmitting(true);
    setLocalError(null);
    try {
      await onModify(prompt);
      setAiPrompt("");
      onClose();
    } catch (error) {
      setLocalError(
        error instanceof Error ? error.message : "Failed to update suggestion"
      );
    } finally {
      setIsAiSubmitting(false);
    }
  };

  const handleSaveDraft = () => {
    setLocalError(null);
    onSaveDraft(buildDraft());
    onClose();
  };

  const handleReset = () => {
    setLocalError(null);
    setEditTitle(baseValues.title);
    setEditDescription(baseValues.description);
    setEditPriority(baseValues.priority);
    setEditDueDate(baseValues.dueDate);
    setEditAssigneeId(baseValues.assigneeId);
    onResetDraft();
  };

  return (
    <div className="space-y-4 rounded-[18px] border border-border/70 bg-background/50 p-3.5">
      <div className="rounded-[18px] border border-border/70 bg-muted/20 p-3">
        <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground/80">
          <HugeiconsIcon icon={SparklesIcon} size={12} />
          AI rewrite
        </div>
        <Textarea
          value={aiPrompt}
          onChange={(event) => setAiPrompt(event.target.value)}
          placeholder="Shorten the title, remove the due date, and assign it to me."
          className="mt-3 min-h-[92px] rounded-xl border-border/70 bg-background/80"
        />
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="text-[11px] text-muted-foreground">
            This updates the suggestion draft first. It does not approve the task.
          </p>
          <Button
            size="sm"
            className="rounded-full"
            disabled={isAiSubmitting || !aiPrompt.trim()}
            onClick={handleAiModify}
          >
            <HugeiconsIcon
              icon={isAiSubmitting ? Refresh01Icon : SparklesIcon}
              className={cn(isAiSubmitting && "animate-spin")}
            />
            Update suggestion
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground/80">
          <HugeiconsIcon icon={PencilIcon} size={12} />
          Manual edits
        </div>
        <div className="grid gap-3">
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-muted-foreground">
              Title
            </label>
            <Input
              value={editTitle}
              onChange={(event) => setEditTitle(event.target.value)}
              className="h-10 rounded-xl border-border/70 bg-background/80"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-muted-foreground">
              Description
            </label>
            <Textarea
              value={editDescription}
              onChange={(event) => setEditDescription(event.target.value)}
              className="min-h-[104px] rounded-xl border-border/70 bg-background/80"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-muted-foreground">
                Priority
              </label>
              <Select
                value={editPriority}
                onValueChange={(value) =>
                  setEditPriority(value as NormalizedTaskPriority)
                }
              >
                <SelectTrigger className="h-10 rounded-xl border-border/70 bg-background/80">
                  <SelectValue placeholder="Priority" />
                </SelectTrigger>
                <SelectContent>
                  {LINEAR_PRIORITY_OPTIONS.map((priority) => (
                    <SelectItem key={priority} value={priority}>
                      {priority}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-muted-foreground">
                Due date
              </label>
              <DatePicker
                value={editDueDate}
                onChange={setEditDueDate}
                onClear={() => setEditDueDate("")}
                className="h-10 rounded-xl border-border/70 bg-background/80 text-sm"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-[11px] font-medium text-muted-foreground">
                Assignee
              </label>
              <div className="rounded-xl border border-border/70 bg-background/80">
                <LinearAssigneePicker
                  members={teamMembers}
                  value={editAssigneeId}
                  onValueChange={setEditAssigneeId}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {localError ? (
        <div className="rounded-xl border border-destructive/25 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {localError}
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-3">
        <p className="text-[11px] text-muted-foreground">
          Manual edits stay local to this chat review until you approve the task.
        </p>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" className="rounded-full" onClick={handleReset}>
            Reset
          </Button>
          <Button variant="outline" size="sm" className="rounded-full" onClick={onClose}>
            Close
          </Button>
          <Button size="sm" className="rounded-full" onClick={handleSaveDraft}>
            <HugeiconsIcon icon={PencilIcon} />
            Save draft
          </Button>
        </div>
      </div>
    </div>
  );
}
