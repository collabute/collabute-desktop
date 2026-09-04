import React from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DocumentsView } from "../../src/renderer/features/documents/components/documents-view";
import { MainContentHeader } from "../../src/renderer/components/layout/main-content-header";
import "../../src/renderer/index.css";
const state = new URLSearchParams(location.search).get("state");
window.allowUploads = state !== "unavailable";
const base = {
  id: "doc_" + "1".repeat(32),
  name: "Product strategy.pdf",
  ownerId: "me",
  ownerName: "You",
  access: "private",
  mediaType: "application/pdf",
  availableToAi: true,
  status: "ready",
  createdAt: "2026-09-04T10:00:00Z",
  updatedAt: "2026-09-04T10:00:00Z",
  size: 84000,
  origin: "hub",
  canManage: true,
  canShare: true,
};
let docs = ["unavailable", "empty"].includes(state ?? "")
  ? []
  : [
      base,
      {
        ...base,
        id: "doc_" + "2".repeat(32),
        name: "Customer research.docx",
        ownerId: "sarah",
        ownerName: "Sarah Chen",
        access: "workspace",
        mediaType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      },
      {
        ...base,
        id: "doc_" + "3".repeat(32),
        name: "Quarterly planning notes.md",
        mediaType: "text/markdown",
        availableToAi: false,
      },
      {
        ...base,
        id: "doc_" + "4".repeat(32),
        name: "Interview transcript.txt",
        mediaType: "text/plain",
        status: "processing",
      },
    ];
let progress = () => {};
window.collabute = {
  documents: {
    list: async () => {
      if (state === "loading") await new Promise(() => {});
      return docs;
    },
    capabilities: async () => ({
      enabled: window.allowUploads,
      extensions: [".pdf", ".docx", ".txt", ".md"],
      maxBytes: 10485760,
      maxFiles: 5,
    }),
    get: async (id) => ({
      ...docs.find((d) => d.id === id),
      sections: [
        {
          index: 0,
          label: "Page 1",
          content:
            "A more thoughtful workspace\n\nHelp people move from conversations to decisions. Keep the next step clear, and make the details easy to find.",
        },
      ],
    }),
    update: async (id, patch) => {
      docs = docs.map((d) => (d.id === id ? { ...d, ...patch } : d));
      return docs.find((d) => d.id === id);
    },
    delete: async (id) => {
      docs = docs.filter((d) => d.id !== id);
    },
    download: async () => {},
    onUploadProgress: (callback) => {
      progress = callback;
      return () => {};
    },
    upload: async (input) => {
      progress({
        uploadId: input.uploadId,
        sent: input.bytes.byteLength,
        total: input.bytes.byteLength,
      });
      const doc = {
        ...base,
        id: "doc_" + crypto.randomUUID().replaceAll("-", ""),
        name: input.name,
        mediaType: "text/plain",
      };
      docs = [doc, ...docs];
      return doc;
    },
  },
  analytics: { track: () => {} },
} as any;
const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
function Preview() {
  return (
    <div className="flex h-screen bg-sidebar text-foreground">
      <aside className="hidden w-60 shrink-0 p-5 min-[1024px]:block">
        <h2 className="text-lg font-semibold">Collabute</h2>
        <p className="mt-10 rounded-lg bg-sidebar-accent px-3 py-2 text-sm">
          Documents
        </p>
        <button
          className="mt-6 text-xs text-muted-foreground"
          onClick={() =>
            (document.documentElement.dataset.theme =
              document.documentElement.dataset.theme === "light"
                ? "dark"
                : "light")
          }
        >
          Switch theme
        </button>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <MainContentHeader pageTitle="Documents" />
        <main className="min-h-0 flex-1 overflow-hidden rounded-tl-[14px] bg-background p-2">
          <DocumentsView
            userId="me"
            onAsk={() => {
              window.asked = true;
            }}
          />
        </main>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <Preview />
  </QueryClientProvider>
);
