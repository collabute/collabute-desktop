import type { ChatArtifactKind } from "./types/artifacts";

const KIND_EXTENSION: Record<ChatArtifactKind, string> = {
  html: "html",
  pdf: "pdf",
  docx: "docx",
  image: "png",
};

const IMAGE_EXTENSION: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

const MAX_NAME_LENGTH = 120;
// Path separators and characters Windows and macOS Finder reject.
const RESERVED_CHARS = /[/\\:*?"<>|]/g;
// C0/C1 controls and bidi marks/overrides, which can disguise an extension
// ("report" + U+202E + "fdp.exe"). ZWNJ stays: Persian words need it.
function isUnsafeChar(char: string): boolean {
  const code = char.codePointAt(0) ?? 0;
  return (
    code < 0x20 ||
    (code >= 0x7f && code <= 0x9f) ||
    code === 0x200e ||
    code === 0x200f ||
    (code >= 0x202a && code <= 0x202e) ||
    (code >= 0x2066 && code <= 0x2069)
  );
}
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

export function artifactFileExtension(
  kind: ChatArtifactKind,
  mimeType?: string | null
): string {
  if (kind === "image" && mimeType) {
    return IMAGE_EXTENSION[mimeType.toLowerCase()] ?? KIND_EXTENSION.image;
  }
  return KIND_EXTENSION[kind] ?? "bin";
}

/** A file name without extension that is safe on macOS and Windows. */
export function sanitizeArtifactFileName(
  title: string,
  fallback = "Untitled"
): string {
  let name = Array.from((title ?? "").normalize("NFC"))
    .filter((char) => !isUnsafeChar(char))
    .join("")
    .replace(RESERVED_CHARS, " ")
    .replace(/\s+/g, " ")
    .trim()
    // Leading dots hide the file; trailing dots and spaces break Windows.
    .replace(/^[.\s]+|[.\s]+$/g, "");
  name = Array.from(name).slice(0, MAX_NAME_LENGTH).join("").trim();
  if (!name) return fallback;
  return WINDOWS_RESERVED.test(name) ? `_${name}` : name;
}

export function buildArtifactFileName(
  title: string,
  kind: ChatArtifactKind,
  mimeType?: string | null
): string {
  return `${sanitizeArtifactFileName(title)}.${artifactFileExtension(kind, mimeType)}`;
}
