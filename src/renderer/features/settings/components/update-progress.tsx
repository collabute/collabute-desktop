import { t } from "@renderer/lib/i18n";
import type { UpdateStatus } from "@shared/types";
import { formatByteProgress, formatBytes } from "@renderer/lib/format-bytes";
import { cn } from "@renderer/lib/utils";

type DownloadingStatus = Extract<UpdateStatus, { status: "downloading" }>;

interface UpdateProgressProps {
  status: DownloadingStatus;
  className?: string;
}

export function getDownloadPercent(status: DownloadingStatus): number {
  return Math.round(Math.min(100, Math.max(0, status.progress)));
}

export function UpdateProgress({ status, className }: UpdateProgressProps) {
  const percent = getDownloadPercent(status);
  const hasTotal = status.totalBytes > 0;

  return (
    <div className={cn("space-y-1.5", className)}>
      <div
        role="progressbar"
        aria-label={t("Update download progress")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={hasTotal ? percent : undefined}
        aria-valuetext={hasTotal ? `${percent}%` : t("Starting download")}
        className="relative h-1 overflow-hidden rounded-full bg-muted"
      >
        {hasTotal ? (
          <div
            className="absolute inset-0 origin-left rounded-full bg-accent transition-transform duration-[var(--motion-slow)] ease-[var(--ease-settle)] motion-reduce:transition-none"
            style={{ transform: `scaleX(${percent / 100})` }}
          />
        ) : (
          <div className="absolute inset-0 animate-shimmer bg-[linear-gradient(90deg,transparent,var(--accent),transparent)] bg-[length:200%_100%] motion-reduce:animate-none motion-reduce:bg-accent/40" />
        )}
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
        <span className="truncate">
          {hasTotal
            ? formatByteProgress(status.transferredBytes, status.totalBytes)
            : "Starting…"}
        </span>
        {status.bytesPerSecond > 0 && (
          <span className="shrink-0">
            {formatBytes(status.bytesPerSecond)}/s
          </span>
        )}
      </div>
    </div>
  );
}
