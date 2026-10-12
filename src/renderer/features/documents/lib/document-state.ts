import { t } from "@renderer/lib/i18n";
import { useSyncExternalStore } from "react";
import type { DocumentContext, SavedDocument } from "@shared/types/documents";

const empty = (): DocumentContext => ({
  selectedIds: [],
  excludedIds: [],
  automatic: true,
});
let state: {
  context: DocumentContext;
  selected: SavedDocument[];
  loading: boolean;
  error: string | null;
} = { context: empty(), selected: [], loading: false, error: null };
const listeners = new Set<() => void>();
const publish = () => listeners.forEach((listener) => listener());
export const getDocumentState = () => state;
export function resolveSelectedDocuments(
  selected: SavedDocument[],
  documents: SavedDocument[] | undefined
): SavedDocument[] {
  if (!documents) return selected;
  return selected.map(
    (doc) =>
      documents.find((item) => item.id === doc.id) ?? {
        ...doc,
        status: "failed",
        error: t(
          "This document is no longer available. Remove it from this chat to continue."
        ),
      }
  );
}
export function useDocumentContext() {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, getDocumentState);
}
export function setDocumentContext(context: DocumentContext) {
  state = { ...state, context };
  publish();
}
export function selectDocuments(documents: SavedDocument[]) {
  const selected = Array.from(
    new Map([...state.selected, ...documents].map((d) => [d.id, d])).values()
  ).slice(0, 5);
  state = {
    ...state,
    selected,
    context: {
      ...state.context,
      selectedIds: selected.map((d) => d.id),
      excludedIds: state.context.excludedIds.filter(
        (id) => !selected.some((d) => d.id === id)
      ),
    },
  };
  publish();
}
export function excludeDocument(id: string) {
  state = {
    ...state,
    selected: state.selected.filter((d) => d.id !== id),
    context: {
      ...state.context,
      selectedIds: state.context.selectedIds.filter((value) => value !== id),
      excludedIds: [...new Set([...state.context.excludedIds, id])],
    },
  };
  publish();
}
let generation = 0;
export const documentContextGeneration = () => generation;
export function resetDocumentContext() {
  generation++;
  state = { context: empty(), selected: [], loading: false, error: null };
  publish();
}
export function hasExplicitDocumentContext(context: DocumentContext) {
  return (
    context.selectedIds.length > 0 ||
    context.excludedIds.length > 0 ||
    context.automatic === false
  );
}
export async function loadDocumentContext(conversationId: string) {
  const current = ++generation;
  state = { context: empty(), selected: [], loading: true, error: null };
  publish();
  try {
    const context = await window.collabute.documents.getContext(conversationId);
    const documents = context.selectedIds.length
      ? await window.collabute.documents.list()
      : [];
    if (generation !== current) return;
    state = {
      context,
      selected: context.selectedIds.map(
        (id) =>
          documents.find((d) => d.id === id) ??
          ({
            id,
            name: t("Unavailable document"),
            status: "failed",
            error: t("Remove this document to continue."),
          } as SavedDocument)
      ),
      loading: false,
      error: null,
    };
  } catch {
    if (generation !== current) return;
    state = {
      ...state,
      loading: false,
      error: t(
        "Could not load this chat’s document sources. Reopen the chat to retry."
      ),
    };
  }
  publish();
}
