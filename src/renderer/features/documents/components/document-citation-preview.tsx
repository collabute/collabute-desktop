import { t } from "@renderer/lib/i18n";
import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@renderer/components/ui/dialog";
import {
  DOCUMENT_CITATION_EVENT,
  parseDocumentCitation,
} from "../lib/document-citations";
import { DocumentDetailPanel } from "./document-detail";
export function DocumentCitationPreview() {
  const [source, setSource] =
    useState<ReturnType<typeof parseDocumentCitation>>(null);
  useEffect(() => {
    const listener = (event: Event) => {
      const href: unknown = (event as CustomEvent).detail;
      if (typeof href === "string") setSource(parseDocumentCitation(href));
    };
    window.addEventListener(DOCUMENT_CITATION_EVENT, listener);
    return () => window.removeEventListener(DOCUMENT_CITATION_EVENT, listener);
  }, []);
  return (
    <Dialog
      open={Boolean(source)}
      onOpenChange={(open) => {
        if (!open) setSource(null);
      }}
    >
      <DialogContent className="flex h-[85vh] max-w-3xl flex-col overflow-hidden p-0">
        <DialogTitle className="sr-only">{t("Document source")}</DialogTitle>
        <DialogDescription className="sr-only">
          {t("The document excerpt cited in this answer.")}
        </DialogDescription>
        {source && (
          <DocumentDetailPanel
            key={source.id}
            id={source.id}
            section={source.section}
            onClose={() => setSource(null)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
