import { useCallback, useEffect, useRef } from "react";
import type { ExternalTask } from "@shared/types";
import { useSettingsAutosave } from "@renderer/features/settings/hooks/use-settings-autosave";

export type TaskDetailDraft = {
  title: string;
  description: string;
  status: ExternalTask["status"];
  priority: ExternalTask["priority"];
  assigneeExternalId: string | null;
  dueDate: string;
};

type UpdateTaskMutation = {
  mutateAsync: (input: {
    taskId: string;
    updates: Record<string, unknown>;
  }) => Promise<ExternalTask | null | undefined>;
  isPending: boolean;
};

export function createTaskDetailDraft(task: ExternalTask): TaskDetailDraft {
  return {
    title: task.title ?? "",
    description: task.description ?? "",
    status: task.status,
    priority: task.priority,
    assigneeExternalId: task.assigneeExternalId,
    dueDate: task.dueDate?.slice(0, 10) ?? "",
  };
}

export function taskDetailDraftHasChanges(
  baseline: TaskDetailDraft,
  draft: TaskDetailDraft
): boolean {
  return (
    draft.title !== baseline.title ||
    draft.description !== baseline.description ||
    draft.status !== baseline.status ||
    draft.priority !== baseline.priority ||
    draft.assigneeExternalId !== baseline.assigneeExternalId ||
    draft.dueDate !== baseline.dueDate
  );
}

export function buildTaskDetailUpdates(
  baseline: ExternalTask,
  draft: TaskDetailDraft
): Record<string, unknown> {
  const updates: Record<string, unknown> = {};
  const normalizedDescription = draft.description.trim();

  if (draft.title !== (baseline.title ?? "")) {
    updates.title = draft.title.trim();
  }

  if (draft.description !== (baseline.description ?? "")) {
    updates.description = normalizedDescription ? draft.description : null;
  }

  if (draft.status !== baseline.status) {
    updates.status = draft.status;
  }

  if (draft.priority !== baseline.priority) {
    updates.priority = draft.priority;
  }

  if (draft.assigneeExternalId !== baseline.assigneeExternalId) {
    updates.assigneeExternalId = draft.assigneeExternalId;
  }

  if (draft.dueDate !== (baseline.dueDate?.slice(0, 10) ?? "")) {
    updates.dueDate = draft.dueDate ? `${draft.dueDate}T12:00:00.000Z` : null;
  }

  return updates;
}

interface UseTaskDetailAutosaveOptions {
  task: ExternalTask | undefined;
  draft: TaskDetailDraft | null;
  updateTask: UpdateTaskMutation;
  onDraftSynced: (draft: TaskDetailDraft) => void;
  debounceMs?: number;
}

export function useTaskDetailAutosave({
  task,
  draft,
  updateTask,
  onDraftSynced,
  debounceMs = 650,
}: UseTaskDetailAutosaveOptions) {
  const taskRef = useRef(task);
  const draftRef = useRef(draft);
  const onDraftSyncedRef = useRef(onDraftSynced);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    taskRef.current = task;
  }, [task]);

  useEffect(() => {
    onDraftSyncedRef.current = onDraftSynced;
  }, [onDraftSynced]);

  const persistDraft = useCallback(
    async (draftToSave: TaskDetailDraft) => {
      const currentTask = taskRef.current;
      if (!currentTask) return;

      if (!draftToSave.title.trim()) {
        throw new Error("Title is required");
      }

      const updates = buildTaskDetailUpdates(currentTask, draftToSave);
      if (Object.keys(updates).length === 0) return;

      const updatedTask = await updateTask.mutateAsync({
        taskId: currentTask.id,
        updates,
      });

      if (!updatedTask) {
        throw new Error("Task update did not return a task");
      }

      const mergedTask: ExternalTask = { ...updatedTask };
      if (
        "description" in updates &&
        updates.description != null &&
        mergedTask.description == null
      ) {
        mergedTask.description = updates.description as string;
      }

      taskRef.current = mergedTask;
      const syncedDraft = createTaskDetailDraft(mergedTask);
      // A response to an earlier edit must not replace text typed while saving.
      if (
        !draftRef.current ||
        !taskDetailDraftHasChanges(draftToSave, draftRef.current)
      ) {
        onDraftSyncedRef.current(syncedDraft);
      }
    },
    [updateTask]
  );

  const autosave = useSettingsAutosave(persistDraft, {
    debounceMs,
    fallbackError: "Failed to save task",
  });
  const { saveSoon } = autosave;

  useEffect(() => {
    if (!task || !draft) return;
    if (!taskDetailDraftHasChanges(createTaskDetailDraft(task), draft)) return;
    saveSoon(draft);
  }, [saveSoon, draft, task]);

  return {
    autosave,
    isSaving: updateTask.isPending,
  };
}
