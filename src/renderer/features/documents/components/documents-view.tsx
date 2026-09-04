import { LoadingState } from "@renderer/components/ui/loading-state";
import { useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  File01Icon,
  PlusSignIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Button } from "@renderer/components/ui/button";
import type { SavedDocument } from "@shared/types/documents";
import { cn } from "@renderer/lib/utils";
import {
  documentAvailability,
  documentKeys,
  useDocumentCapabilities,
  useDocuments,
  useDocumentUploads,
} from "../lib/use-documents";
import { DeleteDocumentsDialog, DocumentDetailPanel } from "./document-detail";
import { UploadStatus } from "./upload-status";

export function DocumentsView({
  userId,
  onAsk,
}: {
  userId: string;
  onAsk: (documents: SavedDocument[]) => void;
}) {
  const query = useDocuments();
  const capabilities = useDocumentCapabilities();
  const { upload } = useDocumentUploads();
  const client = useQueryClient();
  const picker = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState(false);
  const [type, setType] = useState("");
  const [owner, setOwner] = useState("");
  const [availability, setAvailability] = useState("");
  const [sort, setSort] = useState("newest");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [preview, setPreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [deleting, setDeleting] = useState<SavedDocument[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [undo, setUndo] = useState<{ id: string; availableToAi: boolean }[]>(
    []
  );
  const documents = query.data ?? [];
  const selected = documents.filter((doc) => selectedIds.includes(doc.id));
  const visible = useMemo(
    () =>
      documents
        .filter(
          (doc) =>
            (tab === "all" ||
              (tab === "mine"
                ? doc.ownerId === userId
                : doc.access === "workspace")) &&
            doc.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()) &&
            (!type || doc.mediaType === type) &&
            (!owner || doc.ownerId === owner) &&
            (!availability ||
              (availability === "off"
                ? !doc.availableToAi && doc.status === "ready"
                : availability === "ready"
                  ? doc.status === "ready" && doc.availableToAi
                  : doc.status === availability))
        )
        .sort((a, b) =>
          sort === "name"
            ? a.name.localeCompare(b.name)
            : sort === "updated"
              ? b.updatedAt.localeCompare(a.updatedAt)
              : b.createdAt.localeCompare(a.createdAt)
        ),
    [documents, tab, userId, search, type, owner, availability, sort]
  );
  const uploadFiles = (files: File[]) => {
    if (capabilities.data) void upload(files, "hub", capabilities.data);
  };
  const bulkAvailability = async (value: boolean, restore = false) => {
    setBusy(true);
    setNotice("");
    const changes = restore
      ? undo
      : selected
          .filter((doc) => doc.canManage)
          .map((doc) => ({ id: doc.id, availableToAi: value }));
    const previous: typeof undo = [];
    let failures = 0;
    for (const patch of changes) {
      try {
        await window.collabute.documents.update(patch.id, {
          availableToAi: patch.availableToAi,
        });
        const doc = documents.find((doc) => doc.id === patch.id);
        if (doc)
          previous.push({ id: doc.id, availableToAi: doc.availableToAi });
      } catch {
        failures++;
      }
    }
    setUndo(restore ? [] : previous);
    setNotice(
      failures
        ? `${failures} documents could not be updated. Retry those documents.`
        : "AI availability updated."
    );
    await client.invalidateQueries({ queryKey: documentKeys.all });
    setBusy(false);
  };
  return (
    <div
      className="ui-page-enter @container/documents relative flex h-full min-h-0 flex-1 overflow-hidden"
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) {
          event.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node))
          setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        uploadFiles(Array.from(event.dataTransfer.files));
      }}
    >
      <main
        className={cn(
          "flex min-w-0 flex-1 flex-col",
          preview && "hidden xl:flex"
        )}
      >
        <header className="flex flex-wrap items-center justify-between gap-4 px-4 sm:px-6 xl:px-8 pb-5 pt-6">
          <div>
            <h1 className="ui-page-title">Documents</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Your documents, ready for your AI.
            </p>
          </div>
          <Button
            disabled={!capabilities.data?.enabled}
            onClick={() => picker.current?.click()}
          >
            <HugeiconsIcon icon={PlusSignIcon} size={16} />
            Upload files
          </Button>
        </header>
        <input
          ref={picker}
          type="file"
          multiple
          accept={capabilities.data?.extensions.join(",")}
          className="hidden"
          aria-label="Upload documents"
          onChange={(event) => {
            uploadFiles(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />
        <div className="space-y-4 px-4 sm:px-6 xl:px-8 pb-4">
          <div
            className="flex gap-1 border-b border-border"
            aria-label="Document views"
          >
            {[
              ["all", "All documents"],
              ["mine", "Mine"],
              ["shared", "Shared"],
            ].map(([value, label]) => (
              <button
                key={value}
                aria-pressed={tab === value}
                className={cn(
                  "border-b-2 px-3 py-3 text-sm transition-colors",
                  tab === value
                    ? "border-primary font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
                onClick={() => setTab(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-border px-3">
              <HugeiconsIcon
                icon={Search01Icon}
                size={16}
                className="text-muted-foreground"
              />
              <input
                aria-label="Search documents"
                placeholder="Search documents…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="h-9 w-full bg-transparent text-sm outline-none"
              />
            </div>
            <Button
              variant="outline"
              aria-expanded={filter}
              onClick={() => setFilter(!filter)}
            >
              Filters
              {[type, owner, availability].filter(Boolean).length
                ? ` (${[type, owner, availability].filter(Boolean).length})`
                : ""}
            </Button>
            <select
              aria-label="Sort documents"
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              className="rounded-md border border-border bg-background px-2 text-xs"
            >
              <option value="newest">Recently added</option>
              <option value="updated">Recently updated</option>
              <option value="name">Name</option>
            </select>
          </div>
          {filter && (
            <div className="flex flex-wrap gap-2">
              {[
                {
                  label: "File type",
                  value: type,
                  set: setType,
                  options: Array.from(
                    new Set(documents.map((doc) => doc.mediaType))
                  ).map((value) => [
                    value,
                    value === "application/pdf"
                      ? "PDF"
                      : value.includes("wordprocessingml")
                        ? "DOCX"
                        : value.replace("text/", "").toUpperCase(),
                  ]),
                },
                {
                  label: "Owner",
                  value: owner,
                  set: setOwner,
                  options: Array.from(
                    new Map(
                      documents.map((doc) => [doc.ownerId, doc.ownerName])
                    ).entries()
                  ),
                },
                {
                  label: "AI availability",
                  value: availability,
                  set: setAvailability,
                  options: [
                    ["ready", "Available"],
                    ["off", "Off"],
                    ["processing", "Processing"],
                    ["failed", "Needs attention"],
                  ],
                },
              ].map((item) => (
                <select
                  key={item.label}
                  aria-label={item.label}
                  value={item.value}
                  onChange={(event) => item.set(event.target.value)}
                  className="h-8 rounded-md border border-border bg-background px-2 text-xs"
                >
                  <option value="">All {item.label === "AI availability" ? "states" : item.label.toLowerCase() + "s"}</option>
                  {item.options.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              ))}
              <Button
                variant="ghost"
                onClick={() => {
                  setType("");
                  setOwner("");
                  setAvailability("");
                }}
              >
                Clear filters
              </Button>
            </div>
          )}
          {(capabilities.isError || capabilities.data?.enabled === false) && (
            <p
              role="status"
              className="rounded-lg bg-muted p-3 text-xs text-muted-foreground"
            >
              Uploads are temporarily unavailable. Document storage must be
              connected on the server.
            </p>
          )}
          <UploadStatus />
          {notice && (
            <p role="status" className="text-xs">
              {notice}{" "}
              {undo.length > 0 && (
                <button
                  className="underline"
                  disabled={busy}
                  onClick={() => void bulkAvailability(false, true)}
                >
                  Undo
                </button>
              )}
            </p>
          )}
          {selected.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/50 p-2 text-xs">
              <span className="mr-auto">{selected.length} selected</span>
              <Button
                size="sm"
                disabled={
                  selected.length > 5 ||
                  selected.some((doc) => doc.status !== "ready")
                }
                onClick={() => onAsk(selected)}
              >
                Ask about selected
              </Button>
              {selected.every((doc) => doc.canManage) && (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void bulkAvailability(true)}
                  >
                    Enable AI
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void bulkAvailability(false)}
                  >
                    Turn off AI
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={busy}
                    onClick={() => setDeleting(selected)}
                  >
                    Delete
                  </Button>
                </>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSelectedIds([])}
              >
                Clear
              </Button>
            </div>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-4 sm:px-6 xl:px-8 pb-8">
          {query.isPending ? (
            <LoadingState label="Loading your documents…" />
          ) : query.isError && !query.data ? (
            <div className="py-12 text-center">
              <p role="alert" className="mb-3 text-sm">
                Could not load documents.
              </p>
              <Button variant="outline" onClick={() => void query.refetch()}>
                Retry
              </Button>
            </div>
          ) : !visible.length ? (
            <div className="flex min-h-72 flex-col items-center justify-center rounded-2xl border border-dashed border-border p-8 text-center">
              <HugeiconsIcon
                icon={File01Icon}
                size={36}
                className="mb-4 text-muted-foreground"
              />
              <h2 className="text-base font-medium">
                {documents.length
                  ? "No matching documents"
                  : "Your documents belong here"}
              </h2>
              <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                {documents.length
                  ? "Try a different search or clear your filters."
                  : "Add documents your AI can use across conversations. Drop files here or choose them from your computer."}
              </p>
              {!documents.length && (
                <Button
                  className="mt-5"
                  disabled={!capabilities.data?.enabled}
                  onClick={() => picker.current?.click()}
                >
                  Upload your first document
                </Button>
              )}
              <p className="mt-4 text-xs text-muted-foreground">
                Saved to Documents · Only you · Available in future chats
              </p>
            </div>
          ) : (
            <table className="w-full table-fixed text-left text-sm">
              <thead className="sticky top-0 bg-background text-xs text-muted-foreground">
                <tr>
                  <th className="w-9 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select visible documents"
                      checked={
                        visible.length > 0 &&
                        visible.every((doc) => selectedIds.includes(doc.id))
                      }
                      onChange={(event) =>
                        setSelectedIds(
                          event.target.checked
                            ? visible.map((doc) => doc.id)
                            : []
                        )
                      }
                    />
                  </th>
                  <th className="py-3 font-normal">Name</th>
                  <th className="w-28 px-3 font-normal">Access</th>
                  <th className="w-32 px-3 font-normal">AI availability</th>
                  <th className="hidden w-28 px-3 font-normal 2xl:table-cell">
                    Updated
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((doc) => (
                  <tr
                    key={doc.id}
                    className={cn(
                      "group border-t border-border/60 hover:bg-muted/40",
                      preview === doc.id && "bg-muted/60"
                    )}
                  >
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Select ${doc.name}`}
                        checked={selectedIds.includes(doc.id)}
                        onChange={(event) =>
                          setSelectedIds(
                            event.target.checked
                              ? [...selectedIds, doc.id]
                              : selectedIds.filter((id) => id !== doc.id)
                          )
                        }
                      />
                    </td>
                    <td className="max-w-0">
                      <button
                        onClick={() => setPreview(doc.id)}
                        className="flex w-full items-center gap-3 py-4 text-left"
                      >
                        <span className="rounded-lg bg-muted p-2 text-muted-foreground">
                          <HugeiconsIcon icon={File01Icon} size={20} />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium">
                            {doc.name}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {doc.ownerId === userId ? "You" : doc.ownerName} ·{" "}
                            {doc.name.split(".").pop()?.toUpperCase()} ·{" "}
                            {new Date(doc.updatedAt).toLocaleDateString()}
                          </span>
                        </span>
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-3 text-xs text-muted-foreground">
                      {doc.access === "private" ? "Only you" : "Workspace"}
                    </td>
                    <td className="whitespace-nowrap px-3 text-xs">
                      <span
                        className={
                          doc.status === "failed"
                            ? "text-amber-700 dark:text-amber-300"
                            : "text-muted-foreground"
                        }
                      >
                        {documentAvailability(doc)}
                      </span>
                    </td>
                    <td className="hidden whitespace-nowrap px-3 text-xs text-muted-foreground 2xl:table-cell">
                      {new Date(doc.updatedAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>
      {preview && (
        <aside className="min-w-0 flex-1 border-l border-border xl:max-w-[440px]">
          <DocumentDetailPanel
            key={preview}
            id={preview}
            onClose={() => setPreview(null)}
            onAsk={onAsk}
          />
        </aside>
      )}
      {dragging && (
        <div className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-primary bg-background/95 text-lg font-medium">
          Drop documents to upload
        </div>
      )}
      {deleting.length > 0 && (
        <DeleteDocumentsDialog
          documents={deleting}
          onClose={() => {
            setDeleting([]);
            setSelectedIds([]);
          }}
        />
      )}
    </div>
  );
}
