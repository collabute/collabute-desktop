import { dialog, net } from "electron";
import { writeFile } from "node:fs/promises";
import { basename } from "node:path";
import type { AuthService } from "../services/auth";
import type { IpcHandlerRegistry } from "../utils/ipc-handler-registry";
import { createFetchWithAuthRetry } from "../lib/fetch-with-auth-retry";
import { IPC_CHANNELS } from "../../shared/types";
import type {
  DocumentUpload,
  DocumentUpdate,
  DocumentUploadProgress,
  SavedDocument,
} from "../../shared/types/documents";
import { tMain } from "../i18n";

export function registerDocumentHandlers(
  registry: IpcHandlerRegistry,
  auth: AuthService,
  baseUrl: () => string
) {
  const request = createFetchWithAuthRetry(auth);
  const path = (id: string) => encodeURIComponent(id);
  const read = async (response: Response) => {
    if (!response.ok) {
      const data = (await response.json().catch(() => ({}))) as {
        message?: string;
        error?: { message?: string };
      };
      throw new Error(
        data.message ||
          data.error?.message ||
          (response.status === 404
            ? "Documents are not available on this server yet."
            : `Document request failed (${response.status}).`)
      );
    }
    return response.status === 204 ? undefined : response.json();
  };
  const api = (suffix = "", init?: RequestInit) =>
    request(`${baseUrl()}/api/documents${suffix}`, init).then(read);
  registry.registerHandler(IPC_CHANNELS.DOCUMENTS_CAPABILITIES, () =>
    api("/capabilities")
  );
  registry.registerHandler(IPC_CHANNELS.DOCUMENTS_LIST, () => api());
  registry.registerHandler(IPC_CHANNELS.DOCUMENTS_GET, (_, id: string) =>
    api(`/${path(id)}`)
  );
  registry.registerHandler(
    IPC_CHANNELS.DOCUMENTS_CONTEXT,
    async (_, id: string) => {
      const response = await request(
        `${baseUrl()}/api/documents/context/${path(id)}`
      );
      // Older gateways do not expose Documents yet; existing chats must still open.
      if (response.status === 404)
        return { selectedIds: [], excludedIds: [], automatic: true };
      return read(response);
    }
  );
  registry.registerHandler(IPC_CHANNELS.DOCUMENTS_RETRY, (_, id: string) =>
    api(`/${path(id)}/retry`, { method: "POST" })
  );
  registry.registerHandler(
    IPC_CHANNELS.DOCUMENTS_UPDATE,
    (_, id: string, patch: DocumentUpdate) =>
      api(`/${path(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      })
  );
  registry.registerHandler(IPC_CHANNELS.DOCUMENTS_DELETE, (_, id: string) =>
    api(`/${path(id)}`, { method: "DELETE" })
  );
  registry.registerHandler(
    IPC_CHANNELS.DOCUMENTS_DOWNLOAD,
    async (_, id: string) => {
      const doc = await api(`/${path(id)}`);
      const destination = await dialog.showSaveDialog({
        defaultPath: basename(doc.name),
        title: tMain("Save document"),
      });
      if (destination.canceled || !destination.filePath) return;
      const response = await request(
        `${baseUrl()}/api/documents/${path(id)}/download`
      );
      if (!response.ok) {
        await read(response);
        return;
      }
      await writeFile(
        destination.filePath,
        Buffer.from(await response.arrayBuffer())
      );
    }
  );
  registry.registerHandler(
    IPC_CHANNELS.DOCUMENTS_UPLOAD,
    (event, input: DocumentUpload) =>
      uploadDocument(auth, baseUrl, input, (progress) => {
        if (!event.sender.isDestroyed())
          event.sender.send(IPC_CHANNELS.DOCUMENTS_PROGRESS, progress);
      })
  );
}

/** Multipart upload to Documents. Also used to add chat-created files. */
export async function uploadDocument(
  auth: AuthService,
  baseUrl: () => string,
  input: DocumentUpload,
  onProgress?: (progress: DocumentUploadProgress) => void
): Promise<SavedDocument> {
  if (
    !(input.bytes instanceof ArrayBuffer) ||
    input.bytes.byteLength > 10 * 1024 * 1024 ||
    !input.name
  )
    throw new Error("Choose a document smaller than 10 MB.");
  const ownerId = auth.getCurrentUser()?.id;
  const form = new FormData();
  form.append("file", new Blob([input.bytes]), input.name);
  form.append("origin", input.origin === "chat" ? "chat" : "hub");
  const payload = new Request("https://upload.invalid", {
    method: "POST",
    body: form,
  });
  const bytes = Buffer.from(await payload.arrayBuffer());
  const upload = async (
    forceRefresh = false
  ): Promise<{ status: number; body: string }> => {
    if (auth.getCurrentUser()?.id !== ownerId)
      throw new Error("Upload cancelled because the account changed.");
    const token = await auth.getFreshAccessToken({ forceRefresh });
    if (!token) throw new Error("Please sign in to upload documents.");
    return new Promise((resolve, reject) => {
      const req = net.request({
        method: "POST",
        url: `${baseUrl()}/api/documents`,
        redirect: "error",
      });
      req.setHeader("Authorization", `Bearer ${token}`);
      req.setHeader("Content-Type", payload.headers.get("content-type")!);
      const progress = setInterval(() => {
        const state = req.getUploadProgress();
        if (state.active)
          onProgress?.({
            uploadId: input.uploadId,
            sent: state.current,
            total: state.total,
          });
      }, 150);
      const timeout = setTimeout(() => {
        req.abort();
        reject(new Error("Upload timed out. Retry the document."));
      }, 120000);
      const cleanup = () => {
        clearInterval(progress);
        clearTimeout(timeout);
      };
      req.on("error", (error) => {
        cleanup();
        reject(error);
      });
      req.on("response", (response) => {
        let body = "";
        response.on("data", (chunk) => {
          body += chunk.toString();
        });
        response.on("error", (error) => {
          cleanup();
          reject(error);
        });
        response.on("end", () => {
          cleanup();
          resolve({ status: response.statusCode, body });
        });
      });
      req.end(bytes);
    });
  };
  let result = await upload();
  if (result.status === 401) result = await upload(true);
  const data = JSON.parse(result.body || "{}");
  if (result.status < 200 || result.status >= 300)
    throw new Error(
      data.message || data.error?.message || "Upload failed. Please retry."
    );
  return data;
}
