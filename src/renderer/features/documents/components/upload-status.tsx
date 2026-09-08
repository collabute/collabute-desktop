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
            <p className="truncate font-medium">{item.name}</p>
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
                  ? "Saved to Documents"
                  : item.status === "processing"
                    ? "Processing document…"
                    : item.progress === null
                      ? "Waiting to upload…"
                      : `Uploading ${item.progress}%`}
            </p>
            {item.status === "uploading" && item.progress !== null && (
              <progress
                className="mt-1 h-1 w-full accent-primary"
                max={100}
                value={item.progress}
                aria-label={`Uploading ${item.name}`}
              />
            )}
          </div>
          {item.status === "failed" && canRetry(item.id) && (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => void retry(item.id)}
            >
              Retry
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
                ? "Send without this file"
                : "Dismiss"}
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}
