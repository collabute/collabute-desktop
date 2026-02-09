import { useState } from "react";
import {
  ArrowLeftIcon,
  CalendarIcon,
  CheckSquareIcon,
  VideoIcon,
  SpinnerIcon,
  FolderIcon,
} from "@phosphor-icons/react";
import { useFolderItems } from "../../hooks/use-folder-queries";
import { MeetingCard } from "../meetings/meeting-card";
import type {
  Folder,
  FolderContentItem,
  MeetingSource,
  MeetingStatus,
  MeetingListItem,
} from "../../../shared/types";

interface FolderDetailViewProps {
  folder: Folder;
  onBack: () => void;
  onSelectMeeting: (meetingId: string) => void;
}

type ItemTypeFilter = "all" | "meeting" | "task" | "event";

export function FolderDetailView({
  folder,
  onBack,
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
        <FolderHeader
          folder={folder}
          onBack={onBack}
          filter={filter}
          setFilter={setFilter}
          counts={counts}
        />
        <div className="flex-1 flex items-center justify-center">
          <SpinnerIcon className="w-8 h-8 animate-spin text-muted-foreground" />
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
        <FolderHeader
          folder={folder}
          onBack={onBack}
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
      <FolderHeader
        folder={folder}
        onBack={onBack}
        filter={filter}
        setFilter={setFilter}
        counts={counts}
      />

      <div className="flex-1 overflow-y-auto p-6">
        {filteredItems.length === 0 ? (
          <EmptyState filter={filter} />
        ) : (
          <div className="space-y-3 max-w-3xl mx-auto">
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

function FolderHeader({
  folder,
  onBack,
  filter,
  setFilter,
  counts,
}: {
  folder: Folder;
  onBack: () => void;
  filter: ItemTypeFilter;
  setFilter: (f: ItemTypeFilter) => void;
  counts: Record<ItemTypeFilter, number>;
}) {
  return (
    <div className="border-b border-border">
      <div className="flex items-center justify-between px-6 py-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-1 hover:bg-muted rounded-lg transition-colors"
          >
            <ArrowLeftIcon
              weight="fill"
              className="w-5 h-5 text-muted-foreground"
            />
          </button>
          <div className="flex items-center gap-2">
            <FolderIcon
              weight="fill"
              className="w-5 h-5"
              style={{ color: folder.color }}
            />
            <h1 className="text-lg font-semibold text-foreground">
              {folder.name}
            </h1>
          </div>
        </div>
        <span className="text-sm text-muted-foreground">
          {counts.all} {counts.all === 1 ? "item" : "items"}
        </span>
      </div>

      <div className="px-6 pb-4 flex gap-1">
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
          <VideoIcon weight="fill" className="w-4 h-4 mr-1.5" />
          Meetings ({counts.meeting})
        </FilterButton>
        <FilterButton
          active={filter === "task"}
          onClick={() => setFilter("task")}
        >
          <CheckSquareIcon weight="fill" className="w-4 h-4 mr-1.5" />
          Tasks ({counts.task})
        </FilterButton>
        <FilterButton
          active={filter === "event"}
          onClick={() => setFilter("event")}
        >
          <CalendarIcon weight="fill" className="w-4 h-4 mr-1.5" />
          Events ({counts.event})
        </FilterButton>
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
    };
    return (
      <div className="cursor-pointer" onClick={() => onSelectMeeting(item.id)}>
        <MeetingCard
          meeting={meetingItem}
          onClick={() => onSelectMeeting(item.id)}
        />
      </div>
    );
  }

  if (item.type === "task") {
    return (
      <div className="flex items-center gap-3 p-4 rounded-lg border border-border bg-card hover:bg-muted transition-colors">
        <div className="p-2 rounded-full bg-primary/10">
          <CheckSquareIcon weight="fill" className="w-5 h-5 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-medium text-foreground truncate">{item.title}</p>
          <div className="flex items-center gap-2 mt-1">
            <StatusBadge status={item.status} />
            <span className="text-xs text-muted-foreground">
              {new Date(item.createdAt).toLocaleDateString()}
            </span>
          </div>
        </div>
        <PriorityBadge priority={item.priority} />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 p-4 rounded-lg border border-border bg-card hover:bg-muted transition-colors">
      <div className="p-2 rounded-full bg-primary/10">
        <CalendarIcon weight="fill" className="w-5 h-5 text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-medium text-foreground truncate">{item.title}</p>
        <p className="text-sm text-muted-foreground">
          {new Date(item.startTime).toLocaleString()}
        </p>
        {item.attendees && item.attendees.length > 0 && (
          <p className="text-xs text-muted-foreground mt-1">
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
    <span className={`px-2 py-0.5 rounded text-xs font-medium ${colorClass}`}>
      {status.toLowerCase().replace("_", " ")}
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
    <span className={`text-xs font-medium uppercase ${colorClass}`}>
      {priority}
    </span>
  );
}

function EmptyState({ filter }: { filter: ItemTypeFilter }) {
  const messages: Record<string, string> = {
    all: "No items in this folder yet.",
    meeting: "No meetings in this folder.",
    task: "No tasks in this folder.",
    event: "No events in this folder.",
  };

  return (
    <div className="flex flex-col items-center justify-center py-16">
      <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
        <FolderIcon weight="fill" className="w-8 h-8 text-muted-foreground" />
      </div>
      <h3 className="text-lg font-medium text-foreground mb-1">Empty folder</h3>
      <p className="text-sm text-muted-foreground text-center max-w-sm">
        {messages[filter]}
      </p>
    </div>
  );
}
