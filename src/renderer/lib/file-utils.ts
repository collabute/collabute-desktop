/**
 * File utilities for converting files to data URLs
 * Following Vercel AI SDK conventions for file handling
 */

import { t } from "@renderer/lib/i18n";

export interface FilePart {
  type: "file";
  mediaType: string;
  url: string;
  filename?: string;
}

/**
 * Convert a single file to a data URL
 */
export function convertFileToDataURL(file: File): Promise<FilePart> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      resolve({
        type: "file",
        mediaType: file.type || "application/octet-stream",
        url: reader.result as string,
        filename: file.name,
      });
    };

    reader.onerror = () => {
      reject(new Error(t("Failed to read file: {name}", { name: file.name })));
    };

    reader.readAsDataURL(file);
  });
}

/**
 * Convert multiple files to data URLs
 * Accepts File[], FileList, or undefined
 */
export async function convertFilesToDataURLs(
  files: File[] | FileList | undefined
): Promise<FilePart[]> {
  if (!files || files.length === 0) {
    return [];
  }

  const fileArray = Array.from(files);

  return Promise.all(fileArray.map((file) => convertFileToDataURL(file)));
}

/**
 * Extract base64 data from a data URL
 */
export function extractBase64FromDataURL(dataURL: string): {
  base64: string;
  mediaType: string;
} | null {
  const match = dataURL.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    return null;
  }

  return {
    mediaType: match[1],
    base64: match[2],
  };
}

/**
 * Convert a data URL to a Uint8Array buffer
 */
export function dataURLToBuffer(dataURL: string): Uint8Array | null {
  const extracted = extractBase64FromDataURL(dataURL);
  if (!extracted) {
    return null;
  }

  const binaryString = atob(extracted.base64);
  const bytes = new Uint8Array(binaryString.length);

  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  return bytes;
}

/**
 * Check if a file type is an image
 */
export function isImageType(mediaType: string): boolean {
  return mediaType.startsWith("image/");
}

/**
 * Check if a file type is a PDF
 */
export function isPDFType(mediaType: string): boolean {
  return mediaType === "application/pdf";
}

/**
 * Check if a file type is a text file
 */
export function isTextType(mediaType: string): boolean {
  return (
    mediaType.startsWith("text/") ||
    mediaType === "application/json" ||
    mediaType === "application/xml"
  );
}

/**
 * Max characters for inlined text file content
 * ~100K chars keeps well within Claude's context window while allowing meaningful documents
 */
const MAX_INLINE_TEXT_CHARS = 100_000;

/**
 * Check if a file should be inlined as text content
 * Claude API doesn't support .md/.txt as file attachments — read as text instead
 */
export function shouldInlineAsText(file: File): boolean {
  const textMediaTypes = ["text/plain", "text/markdown", "text/x-markdown"];
  const textExtensions = [".md", ".txt", ".markdown"];

  if (textMediaTypes.includes(file.type)) return true;

  // Fallback: check extension (browsers sometimes set empty type for .md)
  const ext = file.name.toLowerCase().slice(file.name.lastIndexOf("."));
  return textExtensions.includes(ext);
}

/**
 * Read a text file and return its content as a string
 */
export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () =>
      reject(new Error(t("Failed to read file: {name}", { name: file.name })));
    reader.readAsText(file);
  });
}

/**
 * Format inlined text file content for inclusion in a chat message
 * Truncates content exceeding MAX_INLINE_TEXT_CHARS to avoid blowing the context window
 */
export function formatInlinedFileContent(
  filename: string,
  content: string
): string {
  const ext = filename.toLowerCase().slice(filename.lastIndexOf("."));
  const label = ext === ".md" || ext === ".markdown" ? "Markdown" : "Text";

  const truncated = content.length > MAX_INLINE_TEXT_CHARS;
  const safeContent = truncated
    ? content.slice(0, MAX_INLINE_TEXT_CHARS) +
      "\n\n[... content truncated — file too large to include in full]"
    : content;

  return `\n\n---\n${label} file: ${filename}\n\n${safeContent}\n---`;
}

/**
 * Check if a file type is audio
 */
export function isAudioType(mediaType: string): boolean {
  return mediaType.startsWith("audio/");
}

/**
 * Get a display name for a file type
 */
export function getFileTypeDisplayName(mediaType: string): string {
  if (isImageType(mediaType)) return t("Image");
  if (isPDFType(mediaType)) return "PDF";
  if (isTextType(mediaType)) return t("Text");
  if (isAudioType(mediaType)) return t("Audio");
  if (mediaType.includes("word")) return t("Document");
  return t("File");
}
