import {
  Cancel01Icon,
  CheckmarkCircle01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Card, CardContent } from "@renderer/components/ui/card";

interface CompanyBrainResultCardProps {
  data: Record<string, unknown>;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

export function CompanyBrainResultCard({ data }: CompanyBrainResultCardProps) {
  const state =
    typeof data.confirmationState === "string"
      ? data.confirmationState
      : undefined;
  const result = asRecord(data.confirmationResult);
  const continuation = asRecord(result?.continuation);
  const resultSource = asRecord(result?.source);
  const previewSource = asRecord(data.source) ?? asRecord(data.proposed);
  const sourceTitle =
    typeof resultSource?.title === "string"
      ? resultSource.title
      : typeof previewSource?.title === "string"
        ? previewSource.title
        : undefined;
  const action =
    result?.action === "correct" || result?.action === "remove"
      ? result.action
      : data.action === "correct" || data.action === "remove"
        ? data.action
        : "ingest";
  const cancelled = state === "cancelled";
  const failed = continuation?.state === "failed";
  const canonicalMessage =
    typeof continuation?.message === "string" &&
    continuation.message.trim().length > 0
      ? continuation.message.trim()
      : undefined;

  const heading = failed
    ? "Company brain change failed"
    : cancelled
      ? "Company brain change cancelled"
      : action === "remove"
        ? "Removed from company brain"
        : action === "correct"
          ? "Company brain source updated"
          : "Saved to company brain";
  const detail = canonicalMessage
    ? canonicalMessage
    : cancelled
      ? "No organization memory was changed."
      : sourceTitle;

  return (
    <Card
      className={
        cancelled || failed
          ? "overflow-hidden border-border/70 py-0"
          : "overflow-hidden border-success/30 bg-success/10 py-0"
      }
    >
      <CardContent className="flex items-start gap-3 p-4">
        <HugeiconsIcon
          icon={cancelled || failed ? Cancel01Icon : CheckmarkCircle01Icon}
          className={
            cancelled || failed
              ? "mt-0.5 shrink-0 text-muted-foreground"
              : "mt-0.5 shrink-0 text-success"
          }
        />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{heading}</p>
          {detail ? (
            <p className="mt-1 break-words text-xs leading-5 text-muted-foreground">
              {detail}
            </p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
