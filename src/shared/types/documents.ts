export interface SavedDocument {
  id: string;
  name: string;
  mediaType: string;
  size: number;
  ownerId: string;
  ownerName: string;
  access: "private" | "workspace";
  availableToAi: boolean;
  status: "processing" | "ready" | "failed" | "deleting";
  error?: string;
  warning?: string;
  origin: "chat" | "hub";
  createdAt: string;
  updatedAt: string;
  canManage: boolean;
  canShare: boolean;
}
export interface DocumentSection {
  index: number;
  label: string;
  content: string;
}
export interface DocumentDetail extends SavedDocument {
  sections: DocumentSection[];
}
export interface DocumentCapabilities {
  extensions: string[];
  maxBytes: number;
  maxFiles: number;
  enabled: boolean;
}
export interface DocumentContext {
  selectedIds: string[];
  excludedIds: string[];
  automatic: boolean;
}
export interface DocumentUpload {
  uploadId: string;
  name: string;
  bytes: ArrayBuffer;
  origin: "chat" | "hub";
}
export interface DocumentUploadProgress {
  uploadId: string;
  sent: number;
  total: number;
}
export interface DocumentUpdate {
  name?: string;
  access?: "private" | "workspace";
  availableToAi?: boolean;
}
export interface DocumentsBridge {
  capabilities(): Promise<DocumentCapabilities>;
  list(): Promise<SavedDocument[]>;
  get(id: string): Promise<DocumentDetail>;
  upload(input: DocumentUpload): Promise<SavedDocument>;
  retry(id: string): Promise<SavedDocument>;
  update(id: string, update: DocumentUpdate): Promise<SavedDocument>;
  delete(id: string): Promise<void>;
  download(id: string): Promise<void>;
  getContext(conversationId: string): Promise<DocumentContext>;
  onUploadProgress(
    callback: (progress: DocumentUploadProgress) => void
  ): () => void;
}
