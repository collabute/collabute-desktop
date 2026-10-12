import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  nativeImage,
  net,
  shell,
} from "electron";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { AuthService } from "../services/auth";
import type { IpcHandlerRegistry } from "../utils/ipc-handler-registry";
import { createFetchWithAuthRetry } from "../lib/fetch-with-auth-retry";
import {
  artifactPreviews,
  printArtifactHtmlToPdf,
} from "../services/artifacts/artifact-preview";
import { uploadDocument } from "./documents";
import { IPC_CHANNELS } from "../../shared/types";
import type {
  ChatArtifactContent,
  ChatArtifactSummary,
} from "../../shared/types/artifacts";
import {
  artifactFileExtension,
  buildArtifactFileName,
} from "../../shared/artifact-filename";
import { tMain } from "../i18n";

interface ArtifactResponse extends ChatArtifactContent {
  fileUrl: string | null;
}

// Presigned file URLs live 15 minutes; reuse a response for less than that.
const CACHE_MS = 10 * 60 * 1000;
const MAX_CACHED = 20;

export function registerArtifactHandlers(
  registry: IpcHandlerRegistry,
  auth: AuthService,
  baseUrl: () => string
) {
  const request = createFetchWithAuthRetry(auth);
  const cache = new Map<string, { value: ArtifactResponse; at: number }>();

  const api = async <T>(suffix: string): Promise<T> => {
    const response = await request(`${baseUrl()}/api/chat/artifacts${suffix}`);
    if (!response.ok) {
      const data = (await response.json().catch(() => ({}))) as {
        message?: string;
        error?: string | { message?: string };
      };
      throw new Error(
        data.message ||
          (typeof data.error === "string" ? data.error : data.error?.message) ||
          (response.status === 404
            ? "This file is no longer available."
            : `File request failed (${response.status}).`)
      );
    }
    return (await response.json()) as T;
  };

  const load = async (id: string, fresh = false): Promise<ArtifactResponse> => {
    if (typeof id !== "string" || !id) throw new Error("Missing file id.");
    // Keyed by account too: a switched account must not see cached files.
    const key = `${auth.getCurrentUser()?.id ?? ""}:${id}`;
    const cached = cache.get(key);
    if (!fresh && cached && Date.now() - cached.at < CACHE_MS)
      return cached.value;
    const value = await api<ArtifactResponse>(`/${encodeURIComponent(id)}`);
    cache.delete(key);
    cache.set(key, { value, at: Date.now() });
    // Sources can be large; keep only the most recent few.
    if (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value!);
    return value;
  };

  const download = async (url: string): Promise<Buffer | null> => {
    const response = await net.fetch(url);
    if (!response.ok) return null;
    return Buffer.from(await response.arrayBuffer());
  };

  /** The deliverable: stored file, a local print for file-less PDFs, or the HTML. */
  const bytesFor = async (
    id: string
  ): Promise<{ bytes: Buffer; artifact: ChatArtifactSummary }> => {
    let content = await load(id);
    if (content.fileUrl) {
      // An expired presigned URL: fetch a fresh one once.
      const bytes =
        (await download(content.fileUrl)) ??
        (await load(id, true).then((next) => {
          content = next;
          return next.fileUrl ? download(next.fileUrl) : null;
        }));
      if (bytes) return { bytes, artifact: content.artifact };
      throw new Error("Couldn't download this file. Try again.");
    }
    const { artifact, source } = content;
    if (artifact.kind === "pdf" && source)
      return { bytes: await printArtifactHtmlToPdf(source), artifact };
    if (artifact.kind === "html" && source)
      return { bytes: Buffer.from(source, "utf8"), artifact };
    throw new Error("This file isn't available yet.");
  };

  const toArrayBuffer = (bytes: Buffer): ArrayBuffer =>
    bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;

  registry.registerHandler(
    IPC_CHANNELS.ARTIFACTS_GET,
    async (_, id: string): Promise<ChatArtifactContent> => {
      const { artifact, source } = await load(id);
      return { artifact, source };
    }
  );

  registry.registerHandler(IPC_CHANNELS.ARTIFACTS_VERSIONS, (_, id: string) =>
    api<ChatArtifactSummary[]>(`/${encodeURIComponent(id)}/versions`)
  );

  registry.registerHandler(
    IPC_CHANNELS.ARTIFACTS_FETCH_FILE,
    async (_, id: string) => toArrayBuffer((await bytesFor(id)).bytes)
  );

  registry.registerHandler(
    IPC_CHANNELS.ARTIFACTS_SET_PREVIEW,
    (event, token: string, html: string) => {
      artifactPreviews.set(event.sender, token, html);
    }
  );

  registry.registerHandler(
    IPC_CHANNELS.ARTIFACTS_RELEASE_PREVIEW,
    (event, token: string) => {
      artifactPreviews.release(event.sender, token);
    }
  );

  registry.registerHandler(
    IPC_CHANNELS.ARTIFACTS_SAVE,
    async (event, id: string): Promise<boolean> => {
      const { artifact } = await load(id);
      const extension = artifactFileExtension(artifact.kind, artifact.mimeType);
      const options = {
        title: tMain("Save file"),
        defaultPath: path.join(
          app.getPath("downloads"),
          buildArtifactFileName(
            artifact.title,
            artifact.kind,
            artifact.mimeType
          )
        ),
        filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
      };
      const owner = BrowserWindow.fromWebContents(event.sender);
      const destination = owner
        ? await dialog.showSaveDialog(owner, options)
        : await dialog.showSaveDialog(options);
      if (destination.canceled || !destination.filePath) return false;
      const { bytes } = await bytesFor(id);
      await writeFile(destination.filePath, bytes);
      return true;
    }
  );

  registry.registerHandler(
    IPC_CHANNELS.ARTIFACTS_OPEN,
    async (_, id: string) => {
      const { bytes, artifact } = await bytesFor(id);
      // One folder per artifact keeps the file name readable and collision-free.
      const folder = path.join(
        app.getPath("temp"),
        "collabute-artifacts",
        randomUUID()
      );
      await mkdir(folder, { recursive: true });
      const file = path.join(
        folder,
        buildArtifactFileName(artifact.title, artifact.kind, artifact.mimeType)
      );
      await writeFile(file, bytes);
      const error = await shell.openPath(file);
      if (error) throw new Error(error);
    }
  );

  registry.registerHandler(
    IPC_CHANNELS.ARTIFACTS_COPY_IMAGE,
    async (_, id: string) => {
      const { bytes, artifact } = await bytesFor(id);
      if (artifact.kind !== "image")
        throw new Error("Only images can be copied.");
      const image = nativeImage.createFromBuffer(bytes);
      if (image.isEmpty()) throw new Error("Couldn't read this image.");
      clipboard.writeImage(image);
    }
  );

  registry.registerHandler(
    IPC_CHANNELS.ARTIFACTS_ADD_TO_DOCUMENTS,
    async (_, id: string) => {
      const { bytes, artifact } = await bytesFor(id);
      if (artifact.kind !== "pdf" && artifact.kind !== "docx")
        throw new Error("Only PDF and Word files can be added to Documents.");
      return uploadDocument(auth, baseUrl, {
        uploadId: randomUUID(),
        name: buildArtifactFileName(
          artifact.title,
          artifact.kind,
          artifact.mimeType
        ),
        bytes: toArrayBuffer(bytes),
        origin: "chat",
      });
    }
  );
}
