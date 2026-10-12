import { getIntlLocale, t } from "@renderer/lib/i18n";
import { Switch } from "@renderer/components/ui/switch";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@renderer/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@renderer/components/ui/dialog";
import type { SavedDocument, DocumentUpdate } from "@shared/types/documents";
import { documentKeys, useDocumentDetail } from "../lib/use-documents";
import { DocumentAvailability, DocumentTypeTile } from "./document-marks";

export function DeleteDocumentsDialog({
  documents,
  onClose,
}: {
  documents: SavedDocument[];
  onClose: () => void;
}) {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [remaining, setRemaining] = useState(documents);
  const remove = async () => {
    setBusy(true);
    setError("");
    const failed: SavedDocument[] = [];
    for (const doc of remaining) {
      try {
        await window.collabute.documents.delete(doc.id);
      } catch {
        failed.push(doc);
      }
    }
    await client.invalidateQueries({ queryKey: documentKeys.all });
    setBusy(false);
    if (!failed.length) onClose();
    else {
      setRemaining(failed);
      setError(
        failed.length === 1
          ? t("1 document could not be deleted. Retry to finish.")
          : t("{count} documents could not be deleted. Retry to finish.", {
              count: failed.length,
            })
      );
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent>
        <DialogTitle>
          {remaining.length === 1
            ? t("Delete “{name}”?", { name: remaining[0].name })
            : t("Delete {count} documents?", { count: remaining.length })}
        </DialogTitle>
        <DialogDescription className="mt-3">
          {t("The original files and their AI context will be removed.")}{" "}
          {remaining.some((d) => d.access === "workspace") &&
            `${t("Workspace members will lose access.")} `}
          {t(
            "Previously sent messages and quoted information remain in chat history."
          )}
        </DialogDescription>
        {error && (
          <p role="alert" className="mt-3 text-xs text-destructive">
            {error}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() => void remove()}
          >
            {busy ? t("Deleting…") : t("Delete documents")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function DocumentDetailPanel({
  id,
  section,
  onClose,
  onAsk,
}: {
  id: string;
  section?: number;
  onClose: () => void;
  onAsk?: (documents: SavedDocument[]) => void;
}) {
  const query = useDocumentDetail(id);
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [undo, setUndo] = useState<DocumentUpdate | null>(null);
  const [rename, setRename] = useState(false);
  const [name, setName] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const doc = query.data;
  useEffect(() => {
    if (section !== undefined && doc)
      panel.current
        ?.querySelector(`[data-document-section="${section}"]`)
        ?.scrollIntoView({ block: "center" });
  }, [doc, section]);
  const change = async (patch: DocumentUpdate, recordUndo = false) => {
    setBusy(true);
    setError("");
    try {
      await window.collabute.documents.update(id, patch);
      if (recordUndo && doc) setUndo({ availableToAi: doc.availableToAi });
      else setUndo(null);
      setRename(false);
      setSharing(false);
      await client.invalidateQueries({ queryKey: documentKeys.all });
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : t("Could not update this document.")
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div
      ref={panel}
      className="flex h-full min-h-0 flex-col bg-background"
      aria-label={t("Document preview")}
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <Button
          variant="ghost"
          size="sm"
          className="rounded-full"
          onClick={onClose}
        >
          <span aria-hidden="true" className="rtl:-scale-x-100">
            ←
          </span>{" "}
          {t("Documents")}
        </Button>
        <span className="text-eyebrow">{t("Preview")}</span>
      </div>
      {query.isPending ? (
        <p className="p-5 text-sm text-muted-foreground" role="status">
          {t("Loading document…")}
        </p>
      ) : query.isError || !doc ? (
        <div className="p-5">
          <p role="alert" className="mb-3 text-sm">
            {t("This document is unavailable or you no longer have access.")}
          </p>
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t("Retry")}
          </Button>
        </div>
      ) : (
        <>
          <div className="space-y-5 border-b border-border p-5">
            <div className="flex items-start gap-3.5">
              <DocumentTypeTile name={doc.name} size="lg" />
              <div className="min-w-0">
                <h2
                  dir="auto"
                  className="font-display break-words text-[22px] leading-tight tracking-[-0.02em]"
                >
                  {doc.name}
                </h2>
                <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                  {doc.ownerName} ·{" "}
                  {t("{value} KB", {
                    value: Math.max(1, Math.round(doc.size / 1024)),
                  })}{" "}
                  ·{" "}
                  {doc.origin === "chat"
                    ? t("Uploaded in chat")
                    : t("Uploaded to Documents")}
                  <span className="mt-0.5 block font-mono text-caption">
                    {t("Updated {date}", {
                      date: new Date(doc.updatedAt).toLocaleString(
                        getIntlLocale()
                      ),
                    })}
                  </span>
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onAsk && (
                <Button
                  className="rounded-full"
                  disabled={doc.status !== "ready"}
                  onClick={() => onAsk([doc])}
                >
                  {t("Ask AI")}
                </Button>
              )}
              <Button
                variant="outline"
                className="rounded-full"
                disabled={busy || doc.status === "deleting"}
                onClick={() =>
                  void window.collabute.documents
                    .download(id)
                    .catch(() =>
                      setError(
                        t("Could not download this document. Please retry.")
                      )
                    )
                }
              >
                {t("Download")}
              </Button>
              {doc.canManage && (
                <details className="relative">
                  <summary
                    className="cursor-pointer list-none rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground"
                    aria-label={t("Document actions")}
                  >
                    {t("More")}
                  </summary>
                  <div className="absolute end-0 z-10 mt-1 grid w-44 gap-1 rounded-[14px] border bg-popover p-1.5 shadow-[var(--shadow-floating)]">
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setName(doc.name);
                        setRename(true);
                      }}
                    >
                      {t("Rename")}
                    </Button>
                    {doc.canShare && (
                      <Button variant="ghost" onClick={() => setSharing(true)}>
                        {doc.access === "private"
                          ? t("Share with workspace")
                          : t("Stop sharing")}
                      </Button>
                    )}
                    <Button
                      variant="destructive"
                      onClick={() => setDeleting(true)}
                    >
                      {t("Delete document")}
                    </Button>
                  </div>
                </details>
              )}
            </div>
            <div className="rounded-[14px] border border-border bg-card p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">{t("Access")}</span>
                <span className="font-medium">
                  {doc.access === "private" ? t("Only you") : t("Workspace")}
                </span>
              </div>
              <label className="mt-3 flex items-center justify-between gap-3">
                <span className="text-muted-foreground">
                  {t("Available to AI")}
                </span>
                <Switch
                  checked={doc.availableToAi}
                  disabled={!doc.canManage || busy || doc.status === "deleting"}
                  onCheckedChange={(checked) =>
                    void change({ availableToAi: checked }, true)
                  }
                />
              </label>
              <p className="mt-2 leading-relaxed text-muted-foreground">
                {t(
                  "AI can find relevant information in this document when answering your questions. Turning this off keeps the file for deliberate selection."
                )}
              </p>
              <div className="mt-3">
                <DocumentAvailability doc={doc} />
              </div>
            </div>
            {undo && (
              <p role="status" className="text-xs">
                {t("AI availability updated.")}{" "}
                <button
                  className="underline"
                  disabled={busy}
                  onClick={() => void change(undo)}
                >
                  {t("Undo")}
                </button>
              </p>
            )}
            {(error || doc.error) && (
              <p role="alert" className="text-xs text-destructive">
                {error || doc.error}
              </p>
            )}
            {doc.warning && (
              <p
                role="status"
                className="rounded-[12px] border border-warning/25 bg-warning/10 p-3 text-xs text-warning"
              >
                {doc.warning}
              </p>
            )}
            {doc.canManage &&
              (doc.status === "failed" || doc.status === "processing") && (
                <Button
                  variant="outline"
                  className="rounded-full"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await window.collabute.documents.retry(id);
                      await client.invalidateQueries({
                        queryKey: documentKeys.all,
                      });
                    } catch (error) {
                      setError(
                        error instanceof Error
                          ? error.message
                          : t("Retry failed.")
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {t("Retry processing")}
                </Button>
              )}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            {!doc.sections.length && (
              <p className="text-sm text-muted-foreground">
                {doc.status === "processing"
                  ? t("Preparing a readable preview…")
                  : t("No readable preview is available yet.")}
              </p>
            )}
            {doc.sections.map((s) => (
              <section
                key={s.index}
                data-document-section={s.index}
                className={`mb-6 rounded-[12px] p-3 ${section === s.index ? "bg-accent/[0.08] ring-1 ring-accent/30" : ""}`}
              >
                <h3 className="text-eyebrow mb-2.5">{s.label}</h3>
                <p
                  dir="auto"
                  className="whitespace-pre-wrap break-words text-[14px] leading-7 text-foreground/90"
                >
                  {s.content}
                </p>
              </section>
            ))}
          </div>
          {deleting && (
            <DeleteDocumentsDialog
              documents={[doc]}
              onClose={() => {
                setDeleting(false);
                onClose();
              }}
            />
          )}
          <Dialog open={rename} onOpenChange={setRename}>
            <DialogContent>
              <DialogTitle>{t("Rename document")}</DialogTitle>
              <DialogDescription>
                {t("The file contents stay the same.")}
              </DialogDescription>
              <form
                className="mt-4 space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void change({ name: name.trim() });
                }}
              >
                <input
                  autoFocus
                  aria-label={t("Document name")}
                  maxLength={255}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                />
                <Button disabled={busy || !name.trim()} type="submit">
                  {t("Save name")}
                </Button>
                {error && (
                  <p role="alert" className="text-xs text-destructive">
                    {error}
                  </p>
                )}
              </form>
            </DialogContent>
          </Dialog>
          <Dialog open={sharing} onOpenChange={setSharing}>
            <DialogContent>
              <DialogTitle>
                {doc.access === "private"
                  ? t("Share with workspace?")
                  : t("Stop sharing?")}
              </DialogTitle>
              <DialogDescription className="mt-3">
                {doc.access === "private"
                  ? t(
                      "Workspace members will be able to read this document and use it in their AI chats. Your chat history stays private."
                    )
                  : t(
                      "Workspace members will lose document access. Previously quoted information remains in their chat history."
                    )}
              </DialogDescription>
              <Button
                className="mt-5"
                disabled={busy}
                onClick={() =>
                  void change({
                    access: doc.access === "private" ? "workspace" : "private",
                  })
                }
              >
                {doc.access === "private"
                  ? t("Share document")
                  : t("Stop sharing")}
              </Button>
              {error && (
                <p role="alert" className="mt-3 text-xs text-destructive">
                  {error}
                </p>
              )}
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}
