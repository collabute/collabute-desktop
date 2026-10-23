import { useState } from "react";
import { Button } from "@renderer/components/ui/button";
import { t } from "@renderer/lib/i18n";
import { humanizeEnum } from "@renderer/features/chat/lib/humanize-enum";

/** One change for many tasks (prepareBulkUpdateTasks), or its result. */
export interface BulkTaskUpdateData {
  type: "bulk_task_preview";
  action: "bulk_update";
  pendingId?: string;
  taskCount?: number;
  tasks?: Array<{ key?: string; success?: boolean }>;
  notFound?: string[];
  proposedChanges?: Record<string, unknown>;
  /** Set once it ran. */
  updated?: number;
  failed?: number;
  error?: string;
}

const SHOWN_KEYS = 8;

export function BulkTaskUpdateCard({
  data,
  onConfirm,
}: {
  data: BulkTaskUpdateData;
  onConfirm?: (
    pendingId: string,
    confirmed: boolean
  ) => Promise<{
    success: boolean;
    result?: Record<string, unknown>;
    error?: string;
  }>;
}) {
  const [state, setState] = useState<
    "pending" | "working" | "done" | "cancelled"
  >(data.updated !== undefined ? "done" : "pending");
  const [result, setResult] = useState<{
    updated: number;
    failed: number;
  } | null>(
    data.updated !== undefined
      ? { updated: data.updated, failed: data.failed ?? 0 }
      : null
  );
  const [error, setError] = useState<string | null>(data.error ?? null);

  const keys = (data.tasks ?? [])
    .map((task) => task.key)
    .filter(Boolean) as string[];
  const count = data.taskCount ?? keys.length;
  const changes = Object.entries(data.proposedChanges ?? {})
    .map(
      ([field, value]) =>
        `${humanizeEnum(field)} → ${humanizeEnum(String(value))}`
    )
    .join(" · ");

  const answer = async (confirmed: boolean) => {
    if (!data.pendingId || !onConfirm) return;
    setState("working");
    setError(null);
    const response = await onConfirm(data.pendingId, confirmed);
    if (!confirmed) {
      setState("cancelled");
      return;
    }
    if (!response.success) {
      setState("pending");
      setError(response.error ?? t("That didn't go through. Try again."));
      return;
    }
    const outcome = response.result ?? {};
    setResult({
      updated: typeof outcome.updated === "number" ? outcome.updated : count,
      failed: typeof outcome.failed === "number" ? outcome.failed : 0,
    });
    setState("done");
  };

  return (
    <div className="rounded-xl border border-border bg-card p-4 text-small">
      <p className="font-medium text-foreground">
        {t("Update {count} tasks", { count })}
      </p>
      {changes ? <p className="mt-1 text-muted-foreground">{changes}</p> : null}
      {keys.length > 0 ? (
        <p className="mt-2 font-mono text-caption text-muted-foreground">
          {keys.slice(0, SHOWN_KEYS).join(", ")}
          {keys.length > SHOWN_KEYS
            ? ` ${t("and {count} more", { count: keys.length - SHOWN_KEYS })}`
            : ""}
        </p>
      ) : null}
      {data.notFound?.length ? (
        <p className="mt-1 text-caption text-muted-foreground">
          {t("Not found: {keys}", {
            keys: data.notFound.slice(0, 5).join(", "),
          })}
        </p>
      ) : null}
      {error ? (
        <p className="mt-2 text-caption text-destructive">{error}</p>
      ) : null}
      {state === "done" && result ? (
        <p className="mt-3 text-caption text-foreground">
          {result.failed > 0
            ? t("Updated {updated}; {failed} didn't change.", result)
            : t("Updated {updated} tasks.", { updated: result.updated })}
        </p>
      ) : state === "cancelled" ? (
        <p className="mt-3 text-caption text-muted-foreground">
          {t("Cancelled")}
        </p>
      ) : data.pendingId && onConfirm ? (
        <div className="mt-3 flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            disabled={state === "working"}
            onClick={() => void answer(false)}
          >
            {t("Cancel")}
          </Button>
          <Button
            type="button"
            size="sm"
            className="rounded-full"
            disabled={state === "working"}
            onClick={() => void answer(true)}
          >
            {t("Confirm")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
