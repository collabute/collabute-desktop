import { getIntlLocale, t } from "@renderer/lib/i18n";
import { Tabs } from "@renderer/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@renderer/components/ui/select";
import { useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  PlusSignIcon,
  SlidersHorizontalIcon,
} from "@hugeicons/core-free-icons";
import {
  ChipCount,
  chipClassName,
  ToolbarSearchField,
} from "@renderer/components/ui/filter-chips";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Button } from "@renderer/components/ui/button";
import type { SavedDocument } from "@shared/types/documents";
import { cn } from "@renderer/lib/utils";
import {
  documentKeys,
  useDocumentCapabilities,
  useDocuments,
  useDocumentUploads,
} from "../lib/use-documents";
import { DeleteDocumentsDialog, DocumentDetailPanel } from "./document-detail";
import { DocumentAvailability, DocumentTypeTile } from "./document-marks";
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
  const availableCount = documents.filter(
    (doc) => doc.availableToAi && doc.status === "ready"
  ).length;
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
        ? t("{count} documents could not be updated. Retry those documents.", {
            count: failures,
          })
        : t("AI availability updated.")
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
          <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 px-5 pb-7 pt-10 @[720px]/document-list:px-8 @[720px]/document-list:pt-12">
            <div>
              <h1 className="headline-arrive font-display text-[38px] leading-[1.02] tracking-[-0.03em] text-foreground">
                {t("Documents.")}
                <em className="block font-light italic">
                  {t("Everything your AI can read.")}
                </em>
              </h1>
              <p className="headline-arrive-sub mt-3 text-[13.5px] text-muted-foreground">
                {documents.length > 0
                  ? t("{documents} · {available} available to AI", {
                      documents:
                        documents.length === 1
                          ? t("1 document")
                          : t("{count} documents", { count: documents.length }),
                      available: availableCount,
                    })
                  : t("Files you keep here are there in every conversation.")}
              </p>
            </div>
            {!isEmptyLibrary && (
              <button
                type="button"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 text-[12.5px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                disabled={!uploadsAvailable}
                onClick={() => picker.current?.click()}
              >
                <HugeiconsIcon icon={PlusSignIcon} size={14} />
                {t("Upload files")}
              </button>
            )}
          </header>
          <input
            ref={picker}
            type="file"
            multiple
            accept={capabilities.data?.extensions.join(",")}
            className="hidden"
            aria-label={t("Upload documents")}
            onChange={(event) => {
              uploadFiles(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
          />
          <div className="space-y-3 px-5 pb-4 @[720px]/document-list:px-8">
            {!isEmptyLibrary && (
              <>
                <div className="mb-5 flex items-center justify-between gap-3">
                  <Tabs
                    tabs={[
                      { id: "all", label: t("All documents") },
                      { id: "mine", label: t("Mine") },
                      { id: "shared", label: t("Shared") },
                    ]}
                    activeTab={tab}
                    onChange={setTab}
                    ariaLabel={t("Document views")}
                    variant="pill"
                    showTrack={false}
                  />
                  <span className="hidden font-mono text-caption text-muted-foreground @[480px]/document-list:block">
                    {visible.length === 1
                      ? t("1 document")
                      : t("{count} documents", { count: visible.length })}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className={chipClassName(
                      filter ? "active" : filterCount > 0 ? "engaged" : "idle"
                    )}
                    aria-expanded={filter}
                    onClick={() => setFilter(!filter)}
                  >
                    <HugeiconsIcon icon={SlidersHorizontalIcon} size={13} />
                    {t("Filters")}
                    {filterCount > 0 && !filter && (
                      <ChipCount count={filterCount} />
                    )}
                  </button>
                  <DocumentSelect
                    label={t("Sort documents")}
                    value={sort}
                    onChange={setSort}
                    options={[
                      ["newest", t("Recently added")],
                      ["updated", t("Recently updated")],
                      ["name", t("Name")],
                    ]}
                    prefix={t("Sort")}
                  />
                  <ToolbarSearchField
                    value={search}
                    onChange={setSearch}
                    placeholder={t("Search documents")}
                    ariaLabel={t("Search documents")}
                    className="w-full @[560px]/document-list:ms-auto @[560px]/document-list:w-[260px]"
                  />
                </div>
                {filter && (
                  <div className="flex flex-wrap gap-2">
                    {[
                      {
                        label: t("File type"),
                        allLabel: t("All file types"),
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
                                ? t("Text")
                                : value === "text/markdown"
                                  ? "Markdown"
                                  : (value.split("/").pop()?.toUpperCase() ??
                                    value),
                        ]),
                      },
                      {
                        label: t("Owner"),
                        allLabel: t("All owners"),
                        value: owner,
                        set: setOwner,
                        options: Array.from(
                          new Map(
                            documents.map((doc) => [doc.ownerId, doc.ownerName])
                          ).entries()
                        ),
                      },
                      {
                        label: t("AI availability"),
                        allLabel: t("All states"),
                        value: availability,
                        set: setAvailability,
                        options: [
                          ["ready", t("Available")],
                          ["off", t("Off")],
                          ["processing", t("Processing")],
                          ["failed", t("Needs attention")],
                        ],
                      },
                    ].map((item) => (
                      <DocumentSelect
                        key={item.label}
                        label={item.label}
                        value={item.value}
                        onChange={item.set}
                        options={[["", item.allLabel], ...item.options]}
                      />
                    ))}
                    <button
                      type="button"
                      className="px-2 text-meta font-medium text-muted-foreground transition-colors hover:text-foreground"
                      onClick={() => {
                        setType("");
                        setOwner("");
                        setAvailability("");
                      }}
                    >
                      {t("Clear filters")}
                    </button>
                  </div>
                )}
              </>
            )}
            {!isEmptyLibrary &&
              (capabilities.isError ||
                capabilities.data?.enabled === false) && (
                <div
                  role="status"
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] border border-border px-4 py-2.5 text-xs text-muted-foreground"
                >
                  <span className="flex-1">
                    {t(
                      "Uploads are unavailable right now. You can still use saved documents."
                    )}
                  </span>
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={capabilities.isFetching}
                    onClick={() => void capabilities.refetch()}
                  >
                    {capabilities.isFetching
                      ? t("Checking…")
                      : t("Check again")}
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
                    {t("Undo")}
                  </button>
                )}
              </p>
            )}
            {selected.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-[14px] border border-accent/30 bg-accent/[0.07] px-3 py-2 text-xs">
                <span className="me-auto font-medium text-foreground">
                  {t("{count} selected", { count: selected.length })}
                </span>
                <Button
                  size="sm"
                  className="rounded-full"
                  disabled={
                    selected.length > 5 ||
                    selected.some((doc) => doc.status !== "ready")
                  }
                  onClick={() => onAsk(selected)}
                >
                  {t("Ask about selected")}
                </Button>
                {selected.every((doc) => doc.canManage) && (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-full"
                      disabled={busy}
                      onClick={() => void bulkAvailability(true)}
                    >
                      {t("Enable AI")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-full"
                      disabled={busy}
                      onClick={() => void bulkAvailability(false)}
                    >
                      {t("Turn off AI")}
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      className="rounded-full"
                      disabled={busy}
                      onClick={() => setDeleting(selected)}
                    >
                      {t("Delete")}
                    </Button>
                  </>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-full"
                  onClick={() => setSelectedIds([])}
                >
                  {t("Clear")}
                </Button>
              </div>
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-auto px-5 pb-8 @[720px]/document-list:px-8">
            {query.isPending ? (
              <div
                aria-label={t("Loading your documents")}
                className="overflow-hidden rounded-[18px] border border-border bg-card"
              >
                {[0, 1, 2, 3].map((row) => (
                  <div
                    key={row}
                    className="flex items-center gap-3.5 border-b border-border px-4 py-3.5 last:border-b-0"
                  >
                    <span className="h-9 w-[30px] rounded-[8px] ui-skeleton" />
                    <span className="flex-1 space-y-2">
                      <span className="block h-3 w-2/5 rounded-full ui-skeleton" />
                      <span className="block h-2.5 w-1/4 rounded-full ui-skeleton" />
                    </span>
                  </div>
                ))}
              </div>
            ) : query.isError && !query.data ? (
              <div className="flex flex-col items-center px-6 py-20 text-center">
                <p
                  role="alert"
                  className="font-display text-[26px] leading-tight tracking-[-0.02em] text-foreground"
                >
                  {t("Couldn't load your documents.")}
                </p>
                <p className="mt-2 text-small text-muted-foreground">
                  {t("Check your connection, then try again.")}
                </p>
                <button
                  type="button"
                  className="mt-5 inline-flex h-8 items-center rounded-full border border-border px-4 text-[12.5px] font-medium text-foreground transition-colors hover:border-foreground/25"
                  onClick={() => void query.refetch()}
                >
                  {t("Try again")}
                </button>
              </div>
            ) : !visible.length ? (
              <div
                className={cn(
                  "flex min-h-[300px] flex-col items-center justify-center rounded-[22px] px-6 py-12 text-center",
                  !documents.length &&
                    uploadsAvailable &&
                    "border border-dashed border-border"
                )}
              >
                {!documents.length ? (
                  <span
                    className="mb-5 flex items-end gap-1.5"
                    aria-hidden="true"
                  >
                    <span className="-rotate-6">
                      <DocumentTypeTile name="a.pdf" size="lg" />
                    </span>
                    <span className="-translate-y-1.5">
                      <DocumentTypeTile name="a.docx" size="lg" />
                    </span>
                    <span className="rotate-6">
                      <DocumentTypeTile name="a.md" size="lg" />
                    </span>
                  </span>
                ) : null}
                <h2 className="font-display text-[26px] leading-tight tracking-[-0.02em] text-foreground">
                  {documents.length
                    ? t("No matching documents")
                    : capabilities.isPending
                      ? t("Getting Documents ready")
                      : uploadsAvailable
                        ? t("Add your first document")
                        : t("Uploads are unavailable")}
                </h2>
                <p className="mt-2 max-w-[320px] text-small leading-5 text-muted-foreground">
                  {documents.length
                    ? t("Try another search or show all your documents.")
                    : capabilities.isPending
                      ? t("Checking whether files can be uploaded…")
                      : uploadsAvailable
                        ? t(
                            "Keep files here to use across your AI conversations. Drop them here or choose files to upload."
                          )
                        : t(
                            "New files can’t be uploaded right now. Check again in a moment."
                          )}
                </p>
                {documents.length ? (
                  <Button
                    variant="outline"
                    className="mt-5 h-8 rounded-full px-4"
                    onClick={resetView}
                  >
                    {t("Show all documents")}
                  </Button>
                ) : uploadsAvailable ? (
                  <>
                    <Button
                      className="mt-6 h-9 rounded-full px-4"
                      onClick={() => picker.current?.click()}
                    >
                      <HugeiconsIcon icon={PlusSignIcon} size={16} />
                      {t("Upload files")}
                    </Button>
                    <p className="mt-4 text-caption text-muted-foreground">
                      {t("Only you · Available to AI in future chats")}
                    </p>
                    {capabilities.data?.extensions.length ? (
                      <p className="mt-1 text-caption text-muted-foreground">
                        {t("{types} · Up to {size} MB per file", {
                          types: capabilities.data.extensions
                            .map((extension) =>
                              extension.replace(/^\./, "").toUpperCase()
                            )
                            .join(", "),
                          size: Math.round(
                            capabilities.data.maxBytes / 1024 / 1024
                          ),
                        })}
                      </p>
                    ) : null}
                  </>
                ) : (
                  !capabilities.isPending && (
                    <Button
                      variant="outline"
                      className="mt-5 h-8 rounded-full px-4"
                      disabled={capabilities.isFetching}
                      onClick={() => void capabilities.refetch()}
                    >
                      {capabilities.isFetching
                        ? t("Checking…")
                        : t("Check again")}
                    </Button>
                  )
                )}
              </div>
            ) : (
              <div className="overflow-hidden rounded-[18px] border border-border bg-card">
                <table className="w-full table-fixed text-start text-small">
                  <thead className="sticky top-0 z-[1] bg-card">
                    <tr className="text-eyebrow text-micro">
                      <th className="w-11 py-3 ps-4">
                        <input
                          type="checkbox"
                          aria-label={t("Select visible documents")}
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
                      <th className="py-3 font-semibold">{t("Name")}</th>
                      <th className="hidden w-28 px-3 font-semibold @[560px]/document-list:table-cell">
                        {t("Access")}
                      </th>
                      <th className="w-36 px-3 font-semibold">{t("AI")}</th>
                      <th className="hidden w-28 px-4 font-semibold @[840px]/document-list:table-cell">
                        {t("Updated")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((doc) => (
                      <tr
                        key={doc.id}
                        className={cn(
                          "group border-t border-border transition-colors duration-[var(--motion-fast)] hover:bg-foreground/[0.025]",
                          (preview === doc.id ||
                            selectedIds.includes(doc.id)) &&
                            "bg-accent/[0.07] hover:bg-accent/[0.09]"
                        )}
                      >
                        <td className="ps-4">
                          <input
                            type="checkbox"
                            className="accent-[var(--accent)]"
                            aria-label={t("Select {name}", { name: doc.name })}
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
                            className="flex w-full items-center gap-3 rounded-md py-3 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                          >
                            <DocumentTypeTile name={doc.name} />
                            <span className="min-w-0">
                              <span
                                dir="auto"
                                className="block truncate text-[14px] font-medium leading-5"
                              >
                                {doc.name}
                              </span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {doc.ownerId === userId
                                  ? t("You")
                                  : doc.ownerName}{" "}
                                · {doc.name.split(".").pop()?.toUpperCase()}
                                <span className="@[560px]/document-list:hidden">
                                  {" "}
                                  ·{" "}
                                  {doc.access === "private"
                                    ? t("Only you")
                                    : t("Workspace")}
                                </span>
                                <span className="hidden @[560px]/document-list:inline @[840px]/document-list:hidden">
                                  {" "}
                                  ·{" "}
                                  {new Date(doc.updatedAt).toLocaleDateString(
                                    getIntlLocale(),
                                    { month: "short", day: "numeric" }
                                  )}
                                </span>
                              </span>
                            </span>
                          </button>
                        </td>
                        <td className="hidden whitespace-nowrap px-3 text-xs text-muted-foreground @[560px]/document-list:table-cell">
                          {doc.access === "private"
                            ? t("Only you")
                            : t("Workspace")}
                        </td>
                        <td className="whitespace-nowrap px-3">
                          <DocumentAvailability doc={doc} />
                        </td>
                        <td className="hidden whitespace-nowrap px-4 font-mono text-caption text-muted-foreground @[840px]/document-list:table-cell">
                          {new Date(doc.updatedAt).toLocaleDateString(
                            getIntlLocale(),
                            {
                              month: "short",
                              day: "numeric",
                            }
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </main>
      {preview && (
        <aside className="min-w-0 flex-1 border-s border-border @[1080px]/documents:max-w-[400px]">
          <DocumentDetailPanel
            key={preview}
            id={preview}
            onClose={() => setPreview(null)}
            onAsk={onAsk}
          />
        </aside>
      )}
      {dragging && uploadsAvailable && (
        <div className="pointer-events-none absolute inset-3 z-20 flex flex-col items-center justify-center gap-2 rounded-[22px] border-2 border-dashed border-lavender bg-background/90 backdrop-blur-sm">
          <span className="font-display text-[28px] tracking-[-0.02em] text-foreground">
            {t("Drop to add")}{" "}
            <em className="font-light">{t("to Documents.")}</em>
          </span>
          <span className="text-small text-muted-foreground">
            {t("Only you can see them until you share.")}
          </span>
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
  prefix,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[][];
  prefix?: string;
}) {
  return (
    <Select
      value={value || "__all"}
      onValueChange={(next) => onChange(next === "__all" ? "" : next)}
    >
      <SelectTrigger
        aria-label={label}
        className={chipClassName(
          value && !prefix ? "engaged" : "idle",
          "w-auto justify-start gap-1.5 bg-transparent py-0 pe-2.5 text-foreground"
        )}
      >
        {prefix ? (
          <span className="text-muted-foreground">{prefix}</span>
        ) : null}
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
