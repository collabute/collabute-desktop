import { t } from "@renderer/lib/i18n";
import { useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  DocumentCapabilities,
  SavedDocument,
} from "@shared/types/documents";
import {
  selectDocuments,
  documentContextGeneration,
  getDocumentState,
  resetDocumentContext,
} from "./document-state";

export const documentKeys = {
  all: ["documents"] as const,
  list: ["documents", "list"] as const,
  detail: (id: string) => ["documents", "detail", id] as const,
};
export function useDocuments(enabled = true) {
  return useQuery({
    queryKey: documentKeys.list,
    queryFn: async () => {
      const documents = await window.collabute.documents.list();
      let changed = false;
      uploads = uploads.map((item) => {
        const document = documents.find((doc) => doc.id === item.document?.id);
        if (
          !document ||
          item.status !== "processing" ||
          document.status === "processing"
        )
          return item;
        changed = true;
        return {
          ...item,
          document,
          status: document.status === "ready" ? "ready" : "failed",
          error: document.error,
        };
      });
      if (changed) publish();
      return documents;
    },
    enabled,
    staleTime: 10000,
    refetchInterval: (query) =>
      query.state.data?.some((d) => d.status === "processing") ? 2000 : false,
  });
}
export function useDocumentCapabilities() {
  return useQuery({
    queryKey: ["documents", "capabilities"],
    queryFn: () => window.collabute.documents.capabilities(),
    staleTime: 60000,
    retry: false,
  });
}
export function useDocumentDetail(id: string | null) {
  return useQuery({
    queryKey: documentKeys.detail(id ?? ""),
    queryFn: () => window.collabute.documents.get(id!),
    enabled: Boolean(id),
    refetchInterval: (query) =>
      query.state.data?.status === "processing" ? 2000 : false,
  });
}
export function documentAvailability(document: SavedDocument) {
  if (document.status === "failed") return t("Needs attention");
  if (document.status === "processing") return t("Processing…");
  if (document.status === "deleting") return t("Deleting…");
  return document.availableToAi ? t("Available") : t("Off");
}
export function validateDocument(
  file: Pick<File, "name" | "size">,
  capabilities: DocumentCapabilities
): string | null {
  if (!capabilities.enabled)
    return t("Document uploads are not available yet.");
  const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
  if (!capabilities.extensions.includes(extension))
    return t("Supported formats: {formats}.", {
      formats: capabilities.extensions.join(", "),
    });
  if (!file.size) return t("This file is empty.");
  if (file.size > capabilities.maxBytes)
    return t("Choose a file smaller than {size} MB.", {
      size: Math.round(capabilities.maxBytes / 1024 / 1024),
    });
  return null;
}
export interface UploadItem {
  id: string;
  name: string;
  progress: number | null;
  status: "uploading" | "processing" | "failed" | "ready";
  error?: string;
  document?: SavedDocument;
  origin: "chat" | "hub";
  contextGeneration?: number;
}
let uploads: UploadItem[] = [];
let generation = 0;
const files = new Map<string, File>();
const listeners = new Set<() => void>();
const publish = () => listeners.forEach((listener) => listener());
function update(id: string, change: Partial<UploadItem>) {
  uploads = uploads.map((item) =>
    item.id === id ? { ...item, ...change } : item
  );
  publish();
}
export function dismissUpload(id: string) {
  uploads = uploads.filter((item) => item.id !== id);
  files.delete(id);
  publish();
}
export function detachChatUploads() {
  uploads = uploads.map((item) =>
    item.origin === "chat" ? { ...item, origin: "hub" } : item
  );
  publish();
}
export function clearChatComposerDocuments() {
  resetDocumentContext();
  detachChatUploads();
}
export function resetDocumentUploads() {
  generation++;
  uploads = [];
  files.clear();
  publish();
}
export function useDocumentUploads() {
  const client = useQueryClient();
  const items = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => uploads
  );
  const run = async (id: string) => {
    const file = files.get(id);
    const item = uploads.find((item) => item.id === id);
    if (!file || !item) return;
    const current = generation;
    update(id, { status: "uploading", progress: null, error: undefined });
    const unsubscribe = window.collabute.documents.onUploadProgress(
      (progress) => {
        if (current !== generation || progress.uploadId !== id) return;
        const ratio = progress.total > 0 ? progress.sent / progress.total : 0;
        update(id, {
          progress: Math.round(ratio * 100),
          status: ratio >= 1 ? "processing" : "uploading",
        });
      }
    );
    try {
      const document = await window.collabute.documents.upload({
        uploadId: id,
        name: file.name,
        bytes: await file.arrayBuffer(),
        origin: item.origin,
      });
      if (current !== generation) return;
      update(id, {
        document,
        status:
          document.status === "failed"
            ? "failed"
            : document.status === "ready"
              ? "ready"
              : "processing",
        error: document.error,
      });
      if (
        item.origin === "chat" &&
        item.contextGeneration === documentContextGeneration()
      )
        selectDocuments([document]);
      await client.invalidateQueries({ queryKey: documentKeys.all });
      if (document.status === "ready") files.delete(id);
    } catch (error) {
      if (current === generation)
        update(id, {
          status: "failed",
          error:
            error instanceof Error
              ? error.message
              : t("Upload failed. Please retry."),
        });
    } finally {
      unsubscribe();
    }
  };
  const upload = async (
    batch: File[],
    origin: "chat" | "hub",
    capabilities: DocumentCapabilities
  ) => {
    const jobs: string[] = [];
    const current = generation;
    const selectedCount =
      origin === "chat"
        ? getDocumentState().context.selectedIds.length +
          uploads.filter(
            (item) =>
              item.origin === "chat" &&
              ["uploading", "processing"].includes(item.status) &&
              !item.document
          ).length
        : 0;
    for (const [index, file] of batch.entries()) {
      const id = crypto.randomUUID();
      const error =
        index + selectedCount >= capabilities.maxFiles
          ? `Choose up to ${capabilities.maxFiles} files at a time.`
          : validateDocument(file, capabilities);
      uploads = [
        ...uploads,
        {
          id,
          name: file.name,
          status: error ? "failed" : "uploading",
          progress: null,
          error: error ?? undefined,
          origin,
          contextGeneration: documentContextGeneration(),
        },
      ];
      if (!error) {
        files.set(id, file);
        jobs.push(id);
      }
    }
    publish();
    // Bound parsing and transfer pressure while preserving independent file failures.
    for (const id of jobs) {
      if (current !== generation) break;
      await run(id);
    }
  };
  return { items, upload, retry: run, canRetry: (id: string) => files.has(id) };
}
