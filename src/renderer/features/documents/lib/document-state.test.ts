import { beforeEach, describe, expect, it } from "bun:test";
import type { SavedDocument } from "@shared/types/documents";
import {
  excludeDocument,
  getDocumentState,
  hasExplicitDocumentContext,
  loadDocumentContext,
  resetDocumentContext,
  resolveSelectedDocuments,
  selectDocuments,
  setDocumentContext,
} from "./document-state";
import { parseDocumentCitation } from "./document-citations";
const document = (id: string) =>
  ({ id, name: `${id}.txt`, status: "ready" }) as SavedDocument;
beforeEach(resetDocumentContext);
describe("chat document selection", () => {
  it("marks removed or revoked sources unusable while retaining a removable chip", () => {
    expect(
      resolveSelectedDocuments([document("removed")], [])[0]
    ).toMatchObject({
      id: "removed",
      status: "failed",
    });
    expect(
      resolveSelectedDocuments([document("loading")], undefined)[0].status
    ).toBe("ready");
  });
  it("deduplicates file references and makes a deliberately reselected file eligible again", () => {
    selectDocuments([document("one"), document("one")]);
    excludeDocument("one");
    expect(getDocumentState().context).toEqual({
      selectedIds: [],
      excludedIds: ["one"],
      automatic: true,
    });
    selectDocuments([document("one")]);
    expect(getDocumentState().context).toEqual({
      selectedIds: ["one"],
      excludedIds: [],
      automatic: true,
    });
  });
  it("keeps explicitly selected sources when automatic retrieval is turned off", () => {
    selectDocuments([document("one")]);
    setDocumentContext({ ...getDocumentState().context, automatic: false });
    expect(getDocumentState().context.selectedIds).toEqual(["one"]);
    resetDocumentContext();
    expect(getDocumentState().context.selectedIds).toEqual([]);
    expect(getDocumentState().context.automatic).toBe(true);
  });
  it("treats empty default sources as implicit so follow-ups can keep saved chat context", () => {
    expect(hasExplicitDocumentContext(getDocumentState().context)).toBe(false);
    selectDocuments([document("one")]);
    expect(hasExplicitDocumentContext(getDocumentState().context)).toBe(true);
  });
  it("only opens valid internal citation targets", () => {
    const path = "doc_" + "a".repeat(32);
    expect(
      parseDocumentCitation(`https://documents.collabute.com/${path}?section=2`)
    ).toEqual({ id: path, section: 2 });
    expect(
      parseDocumentCitation(`https://documents.collabute.com.evil.test/${path}`)
    ).toBeNull();
    expect(
      parseDocumentCitation(
        `https://documents.collabute.com/${path}?section=-1`
      )
    ).toBeNull();
    expect(parseDocumentCitation("javascript:alert(1)")).toBeNull();
  });
  it("loads chats without querying the document library when no files are selected", async () => {
    let listed = false;
    const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        collabute: {
          documents: {
            getContext: async () => ({
              selectedIds: [],
              excludedIds: [],
              automatic: true,
            }),
            list: async () => {
              listed = true;
              throw new Error("Unavailable");
            },
          },
        },
      },
    });
    try {
      await loadDocumentContext("existing-chat");
      expect(listed).toBe(false);
      expect(getDocumentState().error).toBeNull();
    } finally {
      if (previous) Object.defineProperty(globalThis, "window", previous);
      else Reflect.deleteProperty(globalThis, "window");
    }
  });
});
