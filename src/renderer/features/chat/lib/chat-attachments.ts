import { formatInlinedFileContent } from "@renderer/lib/file-utils";

interface TextAttachmentInput {
  name: string;
  content: string;
}

export function buildAttachmentContext(files: TextAttachmentInput[]): string {
  if (files.length === 0) {
    return "";
  }

  return files
    .map((file) => formatInlinedFileContent(file.name, file.content))
    .join("");
}

export function buildAttachmentMessage(
  message: string,
  attachmentContext: string,
  maxLength: number
): string {
  if (!attachmentContext) {
    return message;
  }

  const combined = `${message}${attachmentContext}`;
  if (combined.length <= maxLength) {
    return combined;
  }

  const suffix = "\n\n[Attachment content truncated]";
  const budget = Math.max(0, maxLength - suffix.length);

  return `${combined.slice(0, budget).trimEnd()}${suffix}`;
}
