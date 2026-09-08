import { Tabs } from "@renderer/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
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
  const uploadsAvailable = capabilities.data?.enabled === true;
  const isEmptyLibrary =
    !query.isPending && !query.isError && documents.length === 0;
  const filterCount = [type, owner, availability].filter(Boolean).length;
  const resetView = () => {
    setSearch("");
    setType("");
    setOwner("");
    setAvailability("");
    setTab("all");
  };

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
    if (capabilities.data?.enabled)
      void upload(files, "hub", capabilities.data);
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
          if (uploadsAvailable) setDragging(true);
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
          "@container/document-list flex min-w-0 flex-1 flex-col",
          preview && "hidden @[1080px]/documents:flex"
        )}
      >
        <div className="mx-auto flex h-full min-h-0 w-full max-w-[1120px] flex-col">
          <header className="flex flex-wrap items-start justify-between gap-4 px-5 pb-6 pt-6 @[720px]/document-list:px-8 @[720px]/document-list:pt-8">
            <div>
              <h1 className="ui-page-title">Documents</h1>
              <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
                Your documents, ready for your AI.
              </p>
            </div>
            {!isEmptyLibrary && (
              <Button
                className="mt-0.5 h-8 px-3"
                disabled={!uploadsAvailable}
                onClick={() => picker.current?.click()}
              >
                <HugeiconsIcon icon={PlusSignIcon} size={16} />
                Upload files
              </Button>
            )}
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
          <div className="space-y-3 px-5 pb-4 @[720px]/document-list:px-8">
            {!isEmptyLibrary && (
              <>
                <div className="flex items-start justify-between gap-3 border-b border-border/70">
                  <Tabs
                    tabs={[
                      { id: "all", label: "All documents" },
                      { id: "mine", label: "Mine" },
                      { id: "shared", label: "Shared" },
                    ]}
                    activeTab={tab}
                    onChange={setTab}
                    ariaLabel="Document views"
                    showTrack={false}
                  />
                  <span className="hidden pt-1 text-xs text-muted-foreground @[480px]/document-list:block">
                    {visible.length}{" "}
                    {visible.length === 1 ? "document" : "documents"}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex h-8 min-w-0 basis-full items-center gap-2 rounded-[10px] border border-border bg-card/40 px-2.5 focus-within:border-ring focus-within:ring-1 focus-within:ring-ring/40 @[560px]/document-list:basis-auto @[560px]/document-list:flex-1">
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
                      className="h-full min-w-0 w-full bg-transparent text-[13px] outline-none placeholder:text-muted-foreground"
                    />
                  </div>
                  <Button
                    variant="outline"
                    className="h-8 px-3"
                    aria-expanded={filter}
                    onClick={() => setFilter(!filter)}
                  >
                    Filters
                    {filterCount > 0 && (
                      <span className="ml-1 rounded bg-muted px-1.5 text-[11px]">
                        {filterCount}
                      </span>
                    )}
                  </Button>
                  <DocumentSelect
                    label="Sort documents"
                    value={sort}
                    onChange={setSort}
                    options={[
                      ["newest", "Recently added"],
                      ["updated", "Recently updated"],
                      ["name", "Name"],
                    ]}
                  />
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
                              : value === "text/plain"
                                ? "Text"
                                : value === "text/markdown"
                                  ? "Markdown"
                                  : (value.split("/").pop()?.toUpperCase() ??
                                    value),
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
                      <DocumentSelect
                        key={item.label}
                        label={item.label}
                        value={item.value}
                        onChange={item.set}
                        options={[
                          [
                            "",
                            item.label === "AI availability"
                              ? "All states"
                              : item.label === "File type"
                                ? "All file types"
                                : "All owners",
                          ],
                          ...item.options,
                        ]}
                      />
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
              </>
            )}
            {!isEmptyLibrary &&
              (capabilities.isError ||
                capabilities.data?.enabled === false) && (
                <div
                  role="status"
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border/60 px-3 py-2 text-xs text-muted-foreground"
                >
                  <span className="flex-1">
                    Uploads are unavailable right now. You can still use saved
                    documents.
                  </span>
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={capabilities.isFetching}
                    onClick={() => void capabilities.refetch()}
                  >
                    {capabilities.isFetching ? "Checking…" : "Check again"}
                  </Button>
                </div>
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
          <div className="min-h-0 flex-1 overflow-auto px-5 pb-8 @[720px]/document-list:px-8">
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
              <div
                className={cn(
                  "flex min-h-[280px] flex-col items-center justify-center rounded-[14px] px-6 py-10 text-center",
                  !documents.length &&
                    uploadsAvailable &&
                    "border border-dashed border-border/80"
                )}
              >
                <span className="mb-4 flex size-11 items-center justify-center rounded-xl bg-muted/60 text-muted-foreground">
                  <HugeiconsIcon icon={File01Icon} size={22} />
                </span>
                <h2 className="text-base font-medium tracking-tight">
                  {documents.length
                    ? "No matching documents"
                    : capabilities.isPending
                      ? "Getting Documents ready"
                      : uploadsAvailable
                        ? "Add your first document"
                        : "Uploads are unavailable"}
                </h2>
                <p className="mt-2 max-w-[320px] text-[13px] leading-5 text-muted-foreground">
                  {documents.length
                    ? "Try another search or show all your documents."
                    : capabilities.isPending
                      ? "Checking whether files can be uploaded…"
                      : uploadsAvailable
                        ? "Keep files here to use across your AI conversations. Drop them here or choose files to upload."
                        : "New files can’t be uploaded right now. Check again in a moment."}
                </p>
                {documents.length ? (
                  <Button
                    variant="outline"
                    className="mt-5 h-8 px-3"
                    onClick={resetView}
                  >
                    Show all documents
                  </Button>
                ) : uploadsAvailable ? (
                  <>
                    <Button
                      className="mt-5 h-8 px-3"
                      onClick={() => picker.current?.click()}
                    >
                      <HugeiconsIcon icon={PlusSignIcon} size={16} />
                      Upload files
                    </Button>
                    <p className="mt-4 text-[11px] text-muted-foreground">
                      Only you · Available to AI in future chats
                    </p>
                    {capabilities.data?.extensions.length ? (
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {capabilities.data.extensions
                          .map((extension) =>
                            extension.replace(/^\./, "").toUpperCase()
                          )
                          .join(", ")}{" "}
                        · Up to{" "}
                        {Math.round(capabilities.data.maxBytes / 1024 / 1024)}{" "}
                        MB per file
                      </p>
                    ) : null}
                  </>
                ) : (
                  !capabilities.isPending && (
                    <Button
                      variant="outline"
                      className="mt-5 h-8 px-3"
                      disabled={capabilities.isFetching}
                      onClick={() => void capabilities.refetch()}
                    >
                      {capabilities.isFetching ? "Checking…" : "Check again"}
                    </Button>
                  )
                )}
              </div>
            ) : (
              <table className="w-full table-fixed text-left text-[13px]">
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
                    <th className="hidden w-24 px-3 font-normal @[560px]/document-list:table-cell">
                      Access
                    </th>
                    <th className="w-28 px-2 font-normal">AI availability</th>
                    <th className="hidden w-28 px-3 font-normal @[840px]/document-list:table-cell">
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
                        (preview === doc.id || selectedIds.includes(doc.id)) &&
                          "bg-muted/60"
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
                          className="flex w-full items-center gap-2.5 rounded-md py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                        >
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground">
                            <HugeiconsIcon icon={File01Icon} size={17} />
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-medium">
                              {doc.name}
                            </span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {doc.ownerId === userId ? "You" : doc.ownerName} ·{" "}
                              {doc.name.split(".").pop()?.toUpperCase()}
                              <span className="@[560px]/document-list:hidden">
                                {" "}
                                ·{" "}
                                {doc.access === "private"
                                  ? "Only you"
                                  : "Workspace"}
                              </span>
                              <span className="hidden @[560px]/document-list:inline @[840px]/document-list:hidden">
                                {" "}
                                · {new Date(doc.updatedAt).toLocaleDateString()}
                              </span>
                            </span>
                          </span>
                        </button>
                      </td>
                      <td className="hidden whitespace-nowrap px-3 text-xs text-muted-foreground @[560px]/document-list:table-cell">
                        {doc.access === "private" ? "Only you" : "Workspace"}
                      </td>
                      <td className="whitespace-nowrap px-2 text-xs">
                        <span
                          className={
                            doc.status === "failed"
                              ? "text-warning"
                              : "text-muted-foreground"
                          }
                        >
                          {documentAvailability(doc)}
                        </span>
                      </td>
                      <td className="hidden whitespace-nowrap px-3 text-xs text-muted-foreground @[840px]/document-list:table-cell">
                        {new Date(doc.updatedAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </main>
      {preview && (
        <aside className="min-w-0 flex-1 border-l border-border @[1080px]/documents:max-w-[400px]">
          <DocumentDetailPanel
            key={preview}
            id={preview}
            onClose={() => setPreview(null)}
            onAsk={onAsk}
          />
        </aside>
      )}
      {dragging && uploadsAvailable && (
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

function DocumentSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[][];
}) {
  return (
    <Select
      value={value || "__all"}
      onValueChange={(next) => onChange(next === "__all" ? "" : next)}
    >
      <SelectTrigger
        aria-label={label}
        className="h-8 w-auto min-w-[144px] gap-3 border-border bg-background px-2.5 text-[13px]"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(([key, text]) => (
          <SelectItem key={key} value={key || "__all"}>
            {text}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
