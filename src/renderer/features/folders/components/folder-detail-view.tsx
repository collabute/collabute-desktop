import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Calendar01Icon, CheckmarkSquare01Icon, Folder01Icon, LinerIcon, Video01Icon } from "@hugeicons/core-free-icons";
import { useState } from "react";
import { useFolderItems } from "@renderer/features/folders/hooks/use-folder-queries";
import { cn } from "@renderer/lib/utils";
import { EmptyState } from "@renderer/components/ui/empty-state";
import { MeetingCardMinimal } from "@renderer/features/meetings/components/meeting-card-minimal";
import {
  createDefaultMeetingViewerAccess,
  type Folder,
  type FolderContentItem,
  type MeetingSource,
  type MeetingStatus,
  type MeetingListItem,
} from "@shared/types";

interface FolderDetailViewProps {
  folder: Folder;
  onSelectMeeting: (meetingId: string) => void;
}

type ItemTypeFilter = "all" | "meeting" | "task" | "event";

export function FolderDetailView({
  folder,
  onSelectMeeting,
}: FolderDetailViewProps) {
  const { data, isLoading, error } = useFolderItems(folder.id);
  const [filter, setFilter] = useState<ItemTypeFilter>("all");

  const items: FolderContentItem[] = data?.items ?? [];
  const filteredItems =
    filter === "all"
      ? items
      : items.filter((item: FolderContentItem) => item.type === filter);

  const counts = {
    all: items.length,
    meeting: items.filter((i: FolderContentItem) => i.type === "meeting")
      .length,
    task: items.filter((i: FolderContentItem) => i.type === "task").length,
    event: items.filter((i: FolderContentItem) => i.type === "event").length,
  };

  if (isLoading) {
    return (
      <div className="flex flex-col h-full">
        <FolderFiltersBar
          filter={filter}
          setFilter={setFilter}
          counts={counts}
        />
        <div className="flex-1 flex items-center justify-center">
          <HugeiconsIcon icon={LinerIcon} className="w-8 h-8 animate-spin text-muted-foreground" />
          <p className="mt-3 text-sm text-muted-foreground ml-2">
            Loading folder contents...
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col h-full">
        <FolderFiltersBar
          filter={filter}
          setFilter={setFilter}
          counts={counts}
        />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <p className="text-destructive">Failed to load folder contents</p>
            <p className="text-sm text-muted-foreground mt-1">
              {error.message}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <FolderFiltersBar filter={filter} setFilter={setFilter} counts={counts} />

      <div className="flex-1 overflow-y-auto px-2 py-4">
        {filteredItems.length === 0 ? (
          <FolderEmptyState filter={filter} />
        ) : (
          <div className="space-y-0.5">
            {filteredItems.map((item: FolderContentItem) => (
              <FolderItemCard
                key={`${item.type}-${item.id}`}
                item={item}
                onSelectMeeting={onSelectMeeting}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function FolderFiltersBar({
  filter,
  setFilter,
  counts,
}: {
  filter: ItemTypeFilter;
  setFilter: (f: ItemTypeFilter) => void;
  counts: Record<ItemTypeFilter, number>;
}) {
  return (
    <div className="border-b border-border px-2 py-3">
      <div className="flex items-center justify-between gap-4">
        <div className="flex gap-1">
          <FilterButton
            active={filter === "all"}
            onClick={() => setFilter("all")}
          >
            All ({counts.all})
          </FilterButton>
          <FilterButton
            active={filter === "meeting"}
            onClick={() => setFilter("meeting")}
          >
            <HugeiconsIcon icon={Video01Icon} weight="fill" className="w-4 h-4 mr-1.5" />
            Meetings ({counts.meeting})
          </FilterButton>
          <FilterButton
            active={filter === "task"}
            onClick={() => setFilter("task")}
          >
            <HugeiconsIcon icon={CheckmarkSquare01Icon} weight="fill" className="w-4 h-4 mr-1.5" />
            Tasks ({counts.task})
          </FilterButton>
          <FilterButton
            active={filter === "event"}
            onClick={() => setFilter("event")}
          >
            <HugeiconsIcon icon={Calendar01Icon} weight="fill" className="w-4 h-4 mr-1.5" />
            Events ({counts.event})
          </FilterButton>
        </div>
        <span className="text-sm text-muted-foreground shrink-0">
          {counts.all} {counts.all === 1 ? "item" : "items"}
        </span>
      </div>
    </div>
  );
}

function FilterButton({
  children,
  active,
  onClick,
}: {
  children: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
        active
          ? "bg-primary/15 text-primary"
          : "text-muted-foreground hover:bg-muted"
      }`}
    >
      {children}
    </button>
  );
}

function FolderItemCard({
  item,
  onSelectMeeting,
}: {
  item: FolderContentItem;
  onSelectMeeting: (meetingId: string) => void;
}) {
  if (item.type === "meeting") {
    const meetingItem: MeetingListItem = {
      id: item.id,
      title: item.title,
      source: item.source as MeetingSource,
      status: item.status as MeetingStatus,
      scheduledStart: item.scheduledStart,
      actualStart: item.actualStart,
      actualEnd: item.actualEnd,
      createdAt: item.createdAt,
      participantCount: item.participantCount,
      taskCount: item.taskCount,
      hasTranscription: item.hasTranscription,
      mode: "STANDARD",
      viewerAccess: createDefaultMeetingViewerAccess(),
    };
    return (
      <div className="cursor-pointer">
        <MeetingCardMinimal
          meeting={meetingItem}
          onClick={() => onSelectMeeting(item.id)}
          className="border-none"
          showFolderControl={false}
        />
      </div>
    );
  }

  if (item.type === "task") {
    return (
      <div
        className={cn(
          "group flex items-start gap-3 rounded-lg transition-colors",
          "px-3 py-2.5 hover:bg-muted/50"
        )}
      >
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted/80">
          <HugeiconsIcon icon={CheckmarkSquare01Icon} weight="fill" className="h-[18px] w-[18px] text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[12px] font-medium text-foreground truncate">
            {item.title}
          </p>
          <div className="mt-0.5 flex items-center gap-2 text-[10px] text-muted-foreground">
            <StatusBadge status={item.status} />
            <span>{new Date(item.createdAt).toLocaleDateString()}</span>
          </div>
        </div>
        <PriorityBadge priority={item.priority} />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "group flex items-start gap-3 rounded-lg transition-colors",
        "px-3 py-2.5 hover:bg-muted/50"
      )}
    >
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted/80">
        <HugeiconsIcon icon={Calendar01Icon} weight="fill" className="h-[18px] w-[18px] text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[12px] font-medium text-foreground truncate">
          {item.title}
        </p>
        <p className="mt-0.5 text-[10px] text-muted-foreground">
          {new Date(item.startTime).toLocaleString()}
        </p>
        {item.attendees && item.attendees.length > 0 && (
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            {item.attendees.length} attendee
            {item.attendees.length === 1 ? "" : "s"}
          </p>
        )}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    PENDING: "bg-yellow-500/20 text-yellow-700 dark:text-yellow-400",
    IN_PROGRESS: "bg-amber-500/20 text-amber-700 dark:text-amber-400",
    COMPLETED: "bg-green-500/20 text-green-700 dark:text-green-400",
    CANCELLED: "bg-gray-500/20 text-gray-700 dark:text-gray-400",
    SCHEDULED: "bg-purple-500/20 text-purple-700 dark:text-purple-400",
    PROCESSING: "bg-orange-500/20 text-orange-700 dark:text-orange-400",
    FAILED: "bg-red-500/20 text-red-700 dark:text-red-400",
  };

  const colorClass = colors[status] || "bg-gray-500/20 text-gray-700";

  return (
    <span
      className={`rounded px-2 py-0.5 text-[10px] font-medium ${colorClass}`}
    >
      {(status ?? "unknown").toLowerCase().replace("_", " ")}
    </span>
  );
}

function PriorityBadge({ priority }: { priority: string }) {
  const colors: Record<string, string> = {
    HIGH: "text-red-600",
    MEDIUM: "text-yellow-600",
    LOW: "text-green-600",
  };

  const colorClass = colors[priority] || "text-gray-600";

  return (
    <span className={`text-[10px] font-medium uppercase ${colorClass}`}>
      {priority}
    </span>
  );
}

function FolderEmptyState({ filter }: { filter: ItemTypeFilter }) {
  const messages: Record<string, string> = {
    all: "No items in this folder yet.",
    meeting: "No meetings in this folder.",
    task: "No tasks in this folder.",
    event: "No events in this folder.",
  };

  return (
    <EmptyState
      icon={Folder01Icon}
      title="Empty folder"
      description={messages[filter]}
    />
  );
}
