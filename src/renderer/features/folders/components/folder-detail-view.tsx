import { getIntlLocale, t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import {
  Calendar01Icon,
  CheckmarkSquare01Icon,
  Folder01Icon,
  LinerIcon,
  Video01Icon,
} from "@hugeicons/core-free-icons";
import { useState } from "react";
import { useFolderItems } from "@renderer/features/folders/hooks/use-folder-queries";
import { cn } from "@renderer/lib/utils";
import { EmptyState } from "@renderer/components/ui/empty-state";
import { PageScrollLayout } from "@renderer/components/layout/page-container";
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
      <PageScrollLayout>
        <FolderFiltersBar
          filter={filter}
          setFilter={setFilter}
          counts={counts}
        />
        <div className="flex items-center justify-center py-16">
          <HugeiconsIcon
            icon={LinerIcon}
            className="h-8 w-8 animate-spin text-muted-foreground"
          />
          <p className="ms-2 mt-3 text-sm text-muted-foreground">
            {t("Loading folder contents...")}
          </p>
        </div>
      </PageScrollLayout>
    );
  }

  if (error) {
    return (
      <PageScrollLayout>
        <FolderFiltersBar
          filter={filter}
          setFilter={setFilter}
          counts={counts}
        />
        <div className="flex items-center justify-center py-16">
          <div className="text-center">
            <p className="text-destructive">
              {t("Failed to load folder contents")}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {error.message}
            </p>
          </div>
        </div>
      </PageScrollLayout>
    );
  }

  return (
    <PageScrollLayout>
      <FolderFiltersBar filter={filter} setFilter={setFilter} counts={counts} />

      <div>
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
    </PageScrollLayout>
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
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex gap-1">
        <FilterButton
          active={filter === "all"}
          onClick={() => setFilter("all")}
        >
          {t("All ({count})", { count: counts.all })}
        </FilterButton>
        <FilterButton
          active={filter === "meeting"}
          onClick={() => setFilter("meeting")}
        >
          <HugeiconsIcon
            icon={Video01Icon}
            weight="fill"
            className="w-4 h-4 me-1.5"
          />
          {t("Meetings ({count})", { count: counts.meeting })}
        </FilterButton>
        <FilterButton
          active={filter === "task"}
          onClick={() => setFilter("task")}
        >
          <HugeiconsIcon
            icon={CheckmarkSquare01Icon}
            weight="fill"
            className="w-4 h-4 me-1.5"
          />
          {t("Tasks ({count})", { count: counts.task })}
        </FilterButton>
        <FilterButton
          active={filter === "event"}
          onClick={() => setFilter("event")}
        >
          <HugeiconsIcon
            icon={Calendar01Icon}
            weight="fill"
            className="w-4 h-4 me-1.5"
          />
          {t("Events ({count})", { count: counts.event })}
        </FilterButton>
      </div>
      <span className="shrink-0 text-sm text-muted-foreground">
        {counts.all === 1
          ? t("1 item")
          : t("{count} items", { count: counts.all })}
      </span>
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
          <HugeiconsIcon
            icon={CheckmarkSquare01Icon}
            weight="fill"
            className="h-[18px] w-[18px] text-primary"
          />
        </div>
        <div className="flex-1 min-w-0">
          <p
            dir="auto"
            className="text-meta font-medium text-foreground truncate"
          >
            {item.title}
          </p>
          <div className="mt-0.5 flex items-center gap-2 text-micro text-muted-foreground">
            <StatusBadge status={item.status} />
            <span>
              {new Date(item.createdAt).toLocaleDateString(getIntlLocale())}
            </span>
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
        <HugeiconsIcon
          icon={Calendar01Icon}
          weight="fill"
          className="h-[18px] w-[18px] text-primary"
        />
      </div>
      <div className="flex-1 min-w-0">
        <p
          dir="auto"
          className="text-meta font-medium text-foreground truncate"
        >
          {item.title}
        </p>
        <p className="mt-0.5 text-micro text-muted-foreground">
          {new Date(item.startTime).toLocaleString(getIntlLocale())}
        </p>
        {item.attendees && item.attendees.length > 0 && (
          <p className="mt-0.5 text-micro text-muted-foreground">
            {item.attendees.length === 1
              ? t("1 attendee")
              : t("{count} attendees", { count: item.attendees.length })}
          </p>
        )}
      </div>
    </div>
  );
}

const STATUS_LABELS: Record<string, string> = {
  PENDING: t("Pending"),
  IN_PROGRESS: t("In progress"),
  COMPLETED: t("Completed"),
  CANCELLED: t("Cancelled"),
  SCHEDULED: t("Scheduled"),
  PROCESSING: t("Processing"),
  FAILED: t("Failed"),
};

const PRIORITY_LABELS: Record<string, string> = {
  HIGH: t("High"),
  MEDIUM: t("Medium"),
  LOW: t("Low"),
};

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    PENDING: "bg-[var(--tone-sand)]/20 text-[var(--tone-sand)]",
    IN_PROGRESS: "bg-[var(--tone-sand)]/20 text-[var(--tone-sand)]",
    COMPLETED: "bg-[var(--tone-mint)]/20 text-[var(--tone-mint)]",
    CANCELLED: "bg-gray-500/20 text-gray-700 dark:text-gray-400",
    SCHEDULED: "bg-[var(--tone-lilac)]/20 text-[var(--tone-lilac)]",
    PROCESSING: "bg-[var(--tone-peach)]/20 text-[var(--tone-peach)]",
    FAILED: "bg-[var(--tone-rose)]/20 text-[var(--tone-rose)]",
  };

  const colorClass = colors[status] || "bg-gray-500/20 text-gray-700";

  return (
    <span
      className={`rounded px-2 py-0.5 text-micro font-medium ${colorClass}`}
    >
      {STATUS_LABELS[status] ??
        (status ?? t("unknown")).toLowerCase().replace("_", " ")}
    </span>
  );
}

function PriorityBadge({ priority }: { priority: string }) {
  const colors: Record<string, string> = {
    HIGH: "text-[var(--tone-rose)]",
    MEDIUM: "text-[var(--tone-sand)]",
    LOW: "text-[var(--tone-mint)]",
  };

  const colorClass = colors[priority] || "text-gray-600";

  return (
    <span className={`text-micro font-medium uppercase ${colorClass}`}>
      {PRIORITY_LABELS[priority] ?? priority}
    </span>
  );
}

function FolderEmptyState({ filter }: { filter: ItemTypeFilter }) {
  const messages: Record<string, string> = {
    all: t("No items in this folder yet."),
    meeting: t("No meetings in this folder."),
    task: t("No tasks in this folder."),
    event: t("No events in this folder."),
  };

  return (
    <EmptyState
      icon={Folder01Icon}
      title={t("Empty folder")}
      description={messages[filter]}
    />
  );
}
