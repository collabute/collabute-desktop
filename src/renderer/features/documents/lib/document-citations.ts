export function parseDocumentCitation(href: string) {
  try {
    const url = new URL(href);
    if (
      url.origin !== "https://documents.collabute.com" ||
      !/^\/doc_[a-f0-9]{32}$/.test(url.pathname)
    )
      return null;
    const raw = url.searchParams.get("section");
    const section = raw === null ? undefined : Number(raw);
    if (
      section !== undefined &&
      (!Number.isInteger(section) || section < 0 || section > 10000)
    )
      return null;
    return { id: url.pathname.slice(1), section };
  } catch {
    return null;
  }
}
export const DOCUMENT_CITATION_EVENT = "collabute:document-citation";
