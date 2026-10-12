import { getIntlLocale, t } from "@renderer/lib/i18n";
import type {
  GranolaConnectionStatus,
  GranolaImportJob,
  GranolaImportPreview,
} from "@shared/types";

export const GRANOLA_API_KEYS_URL = "https://docs.granola.ai/introduction";
export const GRANOLA_CSV_MAX_BYTES = 50 * 1024 * 1024;

export type GranolaDialogStep = "connect" | "ready" | "preview" | "progress";

/** Which screen the dialog shows, derived from server state plus local flow. */
export function resolveGranolaDialogStep(input: {
  status: GranolaConnectionStatus | undefined;
  preview: GranolaImportPreview | null;
  activeJobId: string | null;
}): GranolaDialogStep {
  if (input.activeJobId) return "progress";
  if (input.preview) return "preview";
  if (input.status?.connected) return "ready";
  return "connect";
}

export function isGranolaJobActive(
  job: GranolaImportJob | null | undefined
): boolean {
  return job?.status === "queued" || job?.status === "running";
}

/** Failed or stuck-queued jobs can be started again without a new preview. */
export function isGranolaJobResumable(
  job: GranolaImportJob | null | undefined
): boolean {
  return job?.status === "failed" || job?.status === "queued";
}

/** React Query `refetchInterval`: poll while the worker runs, stop when terminal. */
export function granolaJobPollIntervalMs(
  job: GranolaImportJob | undefined
): number | false {
  if (!job) return 2000;
  return isGranolaJobActive(job) ? 2000 : false;
}

export function granolaJobProcessed(job: GranolaImportJob): number {
  return job.imported + job.skipped + job.failed;
}

export function granolaJobPercent(job: GranolaImportJob): number {
  if (job.status === "completed") return 100;
  if (job.total === 0) return 0;
  return Math.min(
    100,
    Math.round((granolaJobProcessed(job) / job.total) * 100)
  );
}

export function formatGranolaJobHeadline(job: GranolaImportJob): string {
  switch (job.status) {
    case "draft":
      return t("Ready to import");
    case "queued":
      return t("Starting import…");
    case "running":
      return job.total > 0
        ? t("Importing {done} / {total}", {
            done: granolaJobProcessed(job),
            total: job.total,
          })
        : t("Reading your Granola notes…");
    case "completed":
      return job.imported === 0
        ? t("Nothing new to import")
        : job.imported === 1
          ? t("Imported 1 note")
          : t("Imported {count} notes", { count: job.imported });
    case "failed":
      return t("Import stopped");
  }
}

export function formatGranolaJobDetail(job: GranolaImportJob): string | null {
  const parts = [
    job.skipped > 0 ? t("{count} unchanged", { count: job.skipped }) : null,
    job.failed > 0 ? t("{count} failed", { count: job.failed }) : null,
  ].filter((part): part is string => part !== null);
  if (job.status === "failed" && job.error) {
    return parts.length > 0 ? `${job.error} ${parts.join(", ")}.` : job.error;
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** Tile subtitle in Settings → Integrations. */
export function formatGranolaTileSubtitle(
  status: GranolaConnectionStatus | undefined
): string | undefined {
  if (!status?.connected) return undefined;
  const job = status.latestJob;
  if (job && isGranolaJobActive(job)) return t("Importing…");
  if (job?.status === "completed") {
    return job.imported === 1
      ? t("1 note imported")
      : t("{count} notes imported", { count: job.imported });
  }
  return status.keyLastFour
    ? t("Key …{lastFour}", { lastFour: status.keyLastFour })
    : undefined;
}

export function formatGranolaPreviewCount(
  preview: GranolaImportPreview
): string {
  if (preview.noteCountIsPartial) {
    return t("{count}+ notes", { count: preview.noteCount });
  }
  return preview.noteCount === 1
    ? t("1 note")
    : t("{count} notes", { count: preview.noteCount });
}

export function formatGranolaPreviewRange(
  preview: GranolaImportPreview
): string | null {
  const earliest = formatMonthYear(preview.earliestNoteAt);
  const latest = formatMonthYear(preview.latestNoteAt);
  if (!earliest && !latest) return null;
  if (earliest === latest || !latest) return earliest;
  if (!earliest) return latest;
  return `${earliest} – ${latest}`;
}

export function validateGranolaCsvFile(file: {
  name: string;
  size: number;
}): string | null {
  if (!/\.csv$/i.test(file.name))
    return t("Choose the .csv file Granola emailed you.");
  if (file.size === 0) return t("This CSV file is empty.");
  if (file.size > GRANOLA_CSV_MAX_BYTES)
    return t("CSV files must be under 50 MB.");
  return null;
}

function formatMonthYear(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(getIntlLocale(), {
    month: "short",
    year: "numeric",
  });
}
