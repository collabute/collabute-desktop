import { t } from "@renderer/lib/i18n";
import { useState } from "react";
import { Button } from "@renderer/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@renderer/components/ui/dialog";
import { useDocuments, useDocumentUploads } from "../lib/use-documents";
import {
  excludeDocument,
  selectDocuments,
  useDocumentContext,
  resolveSelectedDocuments,
} from "../lib/document-state";
import { UploadStatus } from "./upload-status";

export function DocumentSources({
  pickerOpen,
  onPickerOpenChange,
}: {
  pickerOpen: boolean;
  onPickerOpenChange: (open: boolean) => void;
}) {
  const state = useDocumentContext();
  const [search, setSearch] = useState("");
  const query = useDocuments(
    pickerOpen || state.context.selectedIds.length > 0
  );
  const documents = query.data ?? [];
  const selected = resolveSelectedDocuments(state.selected, query.data);
  const { items } = useDocumentUploads();
  const hasUploads = items.some((item) => item.origin === "chat");
  const hasVisibleContent =
    selected.length > 0 || state.error || state.loading || hasUploads;
  return (
    <>
      {hasVisibleContent && (
        <div className="mb-2 space-y-2">
          {selected.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {selected.map((doc) => (
                <span
                  key={doc.id}
                  className="inline-flex max-w-[220px] items-center gap-1 rounded-lg bg-muted px-2 py-1 text-xs"
                >
                  <span className="truncate" title={doc.name} dir="auto">
                    {doc.name}
                  </span>
                  {doc.status !== "ready" && (
                    <span className="text-muted-foreground">
                      {doc.status === "failed" ? t("Failed") : t("Processing")}
                    </span>
                  )}
                  <button
                    className="px-1 text-muted-foreground hover:text-foreground"
                    aria-label={t("Remove {name} from this chat", {
                      name: doc.name,
                    })}
                    onClick={() => excludeDocument(doc.id)}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
          {state.error && (
            <p role="alert" className="text-xs text-destructive">
              {state.error}
            </p>
          )}
          {state.loading && (
            <p role="status" className="text-xs text-muted-foreground">
              {t("Loading document sources…")}
            </p>
          )}
          {hasUploads && (
            <>
              <p className="text-caption text-muted-foreground">
                {t("Saved to Documents · Only you · Available in future chats")}
              </p>
              <UploadStatus origin="chat" />
            </>
          )}
        </div>
      )}
      <Dialog open={pickerOpen} onOpenChange={onPickerOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogTitle>{t("Choose from Documents")}</DialogTitle>
          <DialogDescription>
            {t("Select up to five documents to use in this chat.")}
          </DialogDescription>
          <input
            autoFocus
            aria-label={t("Search saved documents")}
            placeholder={t("Search documents…")}
            className="my-4 h-9 w-full rounded-lg border bg-background px-3 text-sm"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <div className="max-h-80 space-y-1 overflow-auto">
            {query.isPending ? (
              <p role="status" className="text-sm text-muted-foreground">
                {t("Loading documents…")}
              </p>
            ) : query.isError ? (
              <>
                <p role="alert" className="text-sm">
                  {t("Could not load documents.")}
                </p>
                <Button variant="ghost" onClick={() => void query.refetch()}>
                  {t("Retry")}
                </Button>
              </>
            ) : (
              documents
                .filter((doc) =>
                  doc.name
                    .toLocaleLowerCase()
                    .includes(search.toLocaleLowerCase())
                )
                .map((doc) => (
                  <label
                    key={doc.id}
                    className="flex items-center gap-3 rounded-lg p-3 hover:bg-muted/50"
                  >
                    <input
                      type="checkbox"
                      checked={state.context.selectedIds.includes(doc.id)}
                      disabled={
                        doc.status !== "ready" ||
                        (!state.context.selectedIds.includes(doc.id) &&
                          selected.length >= 5)
                      }
                      onChange={(event) =>
                        event.target.checked
                          ? selectDocuments([doc])
                          : excludeDocument(doc.id)
                      }
                    />
                    <span className="min-w-0 text-sm">
                      <span className="block truncate" dir="auto">
                        {doc.name}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {doc.access === "private"
                          ? t("Only you")
                          : t("Workspace")}{" "}
                        ·{" "}
                        {doc.status === "ready"
                          ? t("Ready")
                          : t("Processing or needs attention")}
                      </span>
                    </span>
                  </label>
                ))
            )}
            {!query.isPending && !query.isError && !documents.length && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t("Upload a document to get started.")}
              </p>
            )}
          </div>
          <div className="mt-4 flex justify-end">
            <Button onClick={() => onPickerOpenChange(false)}>
              {t("Done")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
