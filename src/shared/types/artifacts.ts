import type { SavedDocument } from "./documents";

/** Files the chat agent can create with the `createArtifact` tool. */
export type ChatArtifactKind = "html" | "pdf" | "docx" | "image";

/** `tool_result.result` for `createArtifact`, and one row of the versions list. */
export interface ChatArtifactSummary {
  artifactId: string;
  kind: ChatArtifactKind;
  title: string;
  version: number;
  mimeType: string;
  sizeBytes: number | null;
  status: "ready" | "error";
  error?: string;
  /** False when a PDF has only its HTML source and the desktop prints it. */
  hasFile: boolean;
}

/** Payload of the `artifact` stream event, sent while the file is written. */
export interface ChatArtifactStreamUpdate {
  toolCallId: string;
  artifactId?: string;
  kind: ChatArtifactKind;
  title: string;
  version: number;
  status: "generating" | "ready" | "error";
  /** Source text to append: HTML for html/pdf, Markdown for docx. */
  delta?: string;
  error?: string;
}

/** What the renderer gets for one artifact. The presigned file URL stays in main. */
export interface ChatArtifactContent {
  artifact: ChatArtifactSummary;
  source: string | null;
}

export interface ArtifactsBridge {
  get(id: string): Promise<ChatArtifactContent>;
  versions(id: string): Promise<ChatArtifactSummary[]>;
  /** The stored deliverable (image bytes, PDF, DOCX). */
  fetchFile(id: string): Promise<ArrayBuffer>;
  /** Serve `html` at `collabute-artifact://<token>/` for a preview frame. */
  setPreviewHtml(token: string, html: string): Promise<void>;
  releasePreview(token: string): Promise<void>;
  /** Resolves false when the user cancels the save dialog. */
  save(id: string): Promise<boolean>;
  open(id: string): Promise<void>;
  copyImage(id: string): Promise<void>;
  addToDocuments(id: string): Promise<SavedDocument>;
}
