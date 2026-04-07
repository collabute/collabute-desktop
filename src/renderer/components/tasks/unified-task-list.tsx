import type {
  ExternalTask,
  NormalizedTaskStatus,
} from "../../../shared/types";
import { GroupedTaskList } from "./grouped-task-list";

/* ─── Props ─────────────────────────────────────────────── */

interface UnifiedTaskListProps {
  groupedTasks: Map<NormalizedTaskStatus, ExternalTask[]>;
  collapsedGroups: Set<NormalizedTaskStatus>;
  onToggleGroup: (status: NormalizedTaskStatus) => void;
  onSelectTask?: (taskId: string) => void;
  onSettingsClick?: (
    tab?:
      | "profile"
      | "integrations"
      | "mcp"
      | "team"
      | "refer"
      | "billing"
      | "organization"
      | "about"
  ) => void;
}

export function UnifiedTaskList({
  groupedTasks,
  collapsedGroups,
  onToggleGroup,
  onSelectTask,
  onSettingsClick,
}: UnifiedTaskListProps) {
  return (
    <GroupedTaskList
      groupedTasks={groupedTasks}
      collapsedGroups={collapsedGroups}
      onToggleGroup={onToggleGroup}
      onSelectTask={onSelectTask}
      onSettingsClick={onSettingsClick}
    />
  );
}
