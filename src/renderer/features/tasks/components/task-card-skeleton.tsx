import { t } from "@renderer/lib/i18n";
/** Skeleton placeholder that mirrors the ExternalTaskCard layout */
export function TaskCardSkeleton() {
  return (
    <div className="border border-border rounded-lg bg-card overflow-hidden animate-pulse">
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          {/* Content */}
          <div className="flex-1 min-w-0">
            {/* Header: key, status badge, priority */}
            <div className="flex items-center gap-2 mb-2">
              <div className="h-3 w-16 rounded bg-muted" />
              <div className="h-5 w-14 rounded-full bg-muted" />
              <div className="h-3 w-10 rounded bg-muted" />
            </div>

            {/* Title (2 lines) */}
            <div className="space-y-1.5 mb-1">
              <div className="h-3.5 w-3/4 rounded bg-muted" />
              <div className="h-3.5 w-1/2 rounded bg-muted" />
            </div>

            {/* Description */}
            <div className="space-y-1 mt-2">
              <div className="h-3 w-full rounded bg-muted" />
              <div className="h-3 w-2/3 rounded bg-muted" />
            </div>

            {/* Footer: assignee, due, synced */}
            <div className="flex items-center gap-3 mt-3">
              <div className="flex items-center gap-1.5">
                <div className="h-4 w-4 rounded-full bg-muted" />
                <div className="h-2.5 w-16 rounded bg-muted" />
              </div>
              <div className="h-2.5 w-14 rounded bg-muted" />
              <div className="h-2.5 w-20 rounded bg-muted" />
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-1 shrink-0">
            <div className="h-7 w-7 rounded-lg bg-muted" />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Renders multiple skeleton cards with a syncing message */
export function TasksSyncingSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground text-center animate-pulse">
        {t("Syncing your tasks...")}
      </p>
      {Array.from({ length: count }).map((_, i) => (
        <TaskCardSkeleton key={i} />
      ))}
    </div>
  );
}
