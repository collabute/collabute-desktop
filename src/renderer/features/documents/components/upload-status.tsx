import { t } from "@renderer/lib/i18n";
import { Button } from "@renderer/components/ui/button";
import { dismissUpload, useDocumentUploads } from "../lib/use-documents";
import { excludeDocument } from "../lib/document-state";
export function UploadStatus({ origin }: { origin?: "chat" | "hub" }) {
  const { items, retry, canRetry } = useDocumentUploads();
  const visible = items.filter((item) => !origin || item.origin === origin);
  if (!visible.length) return null;
  return (
    <div
      className="space-y-2 rounded-xl border border-border p-3"
      aria-live="polite"
    >
      {visible.map((item) => (
        <div key={item.id} className="flex items-start gap-3 text-xs">
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium" dir="auto">
              {item.name}
            </p>
            <p
              className={
                item.status === "failed"
                  ? "text-destructive"
                  : "text-muted-foreground"
              }
            >
              {item.status === "failed"
                ? item.error
                : item.status === "ready"
                  ? t("Saved to Documents")
                  : item.status === "processing"
                    ? t("Processing document…")
                    : item.progress === null
                      ? t("Waiting to upload…")
                      : t("Uploading {percent}%", { percent: item.progress })}
            </p>
            {item.status === "uploading" && item.progress !== null && (
              <progress
                className="mt-1 h-1 w-full accent-primary"
                max={100}
                value={item.progress}
                aria-label={t("Uploading {name}", { name: item.name })}
              />
            )}
          </div>
          {item.status === "failed" && canRetry(item.id) && (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => void retry(item.id)}
            >
              {t("Retry")}
            </Button>
          )}
          {(item.status === "failed" || item.status === "ready") && (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => {
                if (item.status === "failed" && item.document)
                  excludeDocument(item.document.id);
                dismissUpload(item.id);
              }}
            >
              {item.status === "failed" && origin === "chat"
                ? t("Send without this file")
                : t("Dismiss")}
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}
