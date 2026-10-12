import { humanizeEnum } from "@renderer/features/chat/lib/humanize-enum";
import { t } from "@renderer/lib/i18n";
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
} from "@shared/types";
import { cn } from "@renderer/lib/utils";
import { Button } from "@renderer/components/ui/button";
import { DatePicker } from "@renderer/components/ui/date-picker";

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
  aiPrompt?: string;
  onAiPromptChange?: (value: string) => void;
  aiError?: string | null;
  aiClarification?: string | null;
  isAiSubmitting?: boolean;
}

const PRIORITY_OPTIONS: NormalizedTaskPriority[] = [
  "NONE",
  "LOW",
  "MEDIUM",
  "HIGH",
  "URGENT",
];

const EDITOR_LABEL_CLASS =
  "mb-1.5 block text-micro font-medium uppercase tracking-[0.05em] text-muted-foreground/60";

const EDITOR_FIELD_CLASS =
  "w-full rounded-md border border-transparent bg-background/70 px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-accent/40";

function editorModeButtonClass(isActive: boolean): string {
  return cn(
    "inline-flex h-6 items-center gap-1 rounded border px-2 text-micro font-medium transition-colors disabled:pointer-events-none disabled:opacity-50",
    isActive
      ? "border-accent/30 bg-accent/5 text-accent"
      : "border-border/60 bg-muted/20 text-muted-foreground hover:bg-muted/40 hover:text-foreground"
  );
}

export function SuggestionEditorPanel({
  suggestion,
  teamMembers,
  onModify,
  onManualApprove,
  onClose,
  defaultMode = "ai",
  aiPrompt,
  onAiPromptChange,
  aiError,
  aiClarification,
  isAiSubmitting = false,
}: SuggestionEditorPanelProps) {
  const [mode, setMode] = useState<EditorMode>(defaultMode);
  const [prompt, setPrompt] = useState(aiPrompt ?? "");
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
  const isAiControlled =
    typeof aiPrompt === "string" && Boolean(onAiPromptChange);
  const promptValue = isAiControlled ? aiPrompt : prompt;
  const promptError = isAiControlled ? (aiError ?? null) : error;
  const aiSubmitting = isAiControlled ? isAiSubmitting : isSubmitting;
  const editorDisabled = isSubmitting || aiSubmitting;

  useEffect(() => {
    if (mode !== "ai") return;
    textareaRef.current?.focus();
  }, [mode, aiSubmitting]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || mode !== "ai") return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 120)}px`;
  }, [mode, promptValue]);

  const handleModify = async () => {
    const trimmedPrompt = promptValue.trim();
    if (!trimmedPrompt || editorDisabled) return;

    if (isAiControlled) {
      await onModify(trimmedPrompt);
      return;
    }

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
          : t("Failed to update suggestion")
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualApprove = async () => {
    if (editorDisabled) return;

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
        nextError instanceof Error
          ? nextError.message
          : t("Failed to create task")
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl bg-muted/15 p-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-micro font-medium uppercase tracking-[0.05em] text-muted-foreground/60">
            {t("Edit suggestion")}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t("Adjust the draft before creating the task.")}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setMode("ai");
              if (!isAiControlled) {
                setError(null);
              }
            }}
            disabled={editorDisabled}
            className={editorModeButtonClass(mode === "ai")}
          >
            <HugeiconsIcon icon={SparklesIcon} size={10} weight="fill" />
            {t("AI edit")}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("manual");
              setError(null);
            }}
            disabled={editorDisabled}
            className={editorModeButtonClass(mode === "manual")}
          >
            <HugeiconsIcon icon={PencilIcon} size={10} />
            {t("Edit fields")}
          </button>
        </div>
      </div>

      {mode === "ai" ? (
        <div className="space-y-3">
          <div>
            <label className={EDITOR_LABEL_CLASS}>
              {t("Tell AI what to change")}
            </label>
            <textarea
              ref={textareaRef}
              value={promptValue}
              onChange={(event) => {
                if (isAiControlled) {
                  onAiPromptChange?.(event.target.value);
                } else {
                  setPrompt(event.target.value);
                }
              }}
              rows={1}
              placeholder={t(
                "Shorten the title, remove the due date, and assign it to me."
              )}
              className={cn(
                EDITOR_FIELD_CLASS,
                "min-h-[76px] resize-none leading-5"
              )}
            />
            <p className="mt-1.5 text-caption text-muted-foreground">
              {t(
                "The suggestion stays pending. You can review it again before approving."
              )}
            </p>
          </div>
          {aiClarification ? (
            <p className="rounded-md bg-[var(--tone-sand)]/10 px-3 py-2 text-xs text-[var(--tone-sand)]">
              {aiClarification}
            </p>
          ) : null}
          {promptError ? (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {promptError}
            </p>
          ) : null}
          <div className="flex items-center justify-end gap-1.5 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              disabled={editorDisabled}
              className="h-7 rounded-md px-2.5 text-muted-foreground"
            >
              {t("Cancel")}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleModify}
              disabled={editorDisabled || !promptValue.trim()}
              className="h-7 rounded-md bg-accent px-3 text-accent-foreground hover:bg-accent/90"
            >
              {aiSubmitting ? (
                <HugeiconsIcon icon={LinerIcon} className="animate-spin" />
              ) : (
                <HugeiconsIcon icon={SparklesIcon} weight="fill" />
              )}
              {t("Update suggestion")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <label className={EDITOR_LABEL_CLASS}>{t("Title")}</label>
            <input
              type="text"
              value={editTitle}
              onChange={(event) => setEditTitle(event.target.value)}
              className={EDITOR_FIELD_CLASS}
            />
          </div>

          <div>
            <label className={EDITOR_LABEL_CLASS}>{t("Description")}</label>
            <textarea
              value={editDescription}
              onChange={(event) => setEditDescription(event.target.value)}
              rows={3}
              className={cn(EDITOR_FIELD_CLASS, "resize-none leading-5")}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={EDITOR_LABEL_CLASS}>{t("Priority")}</label>
              <select
                value={editPriority}
                onChange={(event) =>
                  setEditPriority(event.target.value as NormalizedTaskPriority)
                }
                className={EDITOR_FIELD_CLASS}
              >
                {PRIORITY_OPTIONS.map((priority) => (
                  <option key={priority} value={priority}>
                    {humanizeEnum(priority)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={EDITOR_LABEL_CLASS}>{t("Due date")}</label>
              <DatePicker
                value={editDueDate ? editDueDate.split("T")[0] : undefined}
                onChange={(value) =>
                  setEditDueDate(value ? `${value}T00:00:00Z` : "")
                }
                placeholder={t("Pick a date")}
                className="h-9 rounded-md border-transparent bg-background/70 px-3 text-sm focus-visible:ring-accent/40"
              />
            </div>
          </div>

          {teamMembers && teamMembers.length > 0 ? (
            <div>
              <label className={EDITOR_LABEL_CLASS}>{t("Assignee")}</label>
              <select
                value={editAssigneeId || ""}
                onChange={(event) =>
                  setEditAssigneeId(event.target.value || null)
                }
                className={EDITOR_FIELD_CLASS}
              >
                <option value="">{t("Unassigned")}</option>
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

          {error ? (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex items-center justify-end gap-1.5 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              disabled={editorDisabled}
              className="h-7 rounded-md px-2.5 text-muted-foreground"
            >
              {t("Cancel")}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleManualApprove}
              disabled={editorDisabled}
              className="h-7 rounded-md bg-accent px-3 text-accent-foreground hover:bg-accent/90"
            >
              {isSubmitting ? (
                <HugeiconsIcon icon={LinerIcon} className="animate-spin" />
              ) : (
                <HugeiconsIcon icon={PencilIcon} />
              )}
              {t("Save & approve")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
