import type { ChatMessagePart } from "@shared/types";
import { t } from "@renderer/lib/i18n";

export const PASTED_TEXT_COLLAPSE_MIN_CHARACTERS = 800;
export const PASTED_TEXT_COLLAPSE_MIN_LINES = 8;
export const PASTED_TEXT_LABEL_MAX_CHARACTERS = 44;
export const MAX_PASTED_TEXT_ATTACHMENTS = 3;
export const MAX_PASTED_TEXT_CHARACTERS = 100_000;
export const MAX_TOTAL_PASTED_TEXT_CHARACTERS = 100_000;

export interface PastedTextContext {
  label: string;
  text: string;
}

export interface PastedTextAttachment extends PastedTextContext {
  id: string;
}

export function shouldCollapsePastedText(text: string): boolean {
  if (!text.trim()) return false;

  const lineCount = text.split(/\r?\n/).length;
  return (
    text.length >= PASTED_TEXT_COLLAPSE_MIN_CHARACTERS ||
    lineCount >= PASTED_TEXT_COLLAPSE_MIN_LINES
  );
}

export function getPastedTextLabel(text: string): string {
  const firstLine =
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean)
      ?.replace(/\s+/g, " ") ?? t("Pasted text");

  if (firstLine.length <= PASTED_TEXT_LABEL_MAX_CHARACTERS) {
    return firstLine;
  }

  return `${firstLine.slice(0, PASTED_TEXT_LABEL_MAX_CHARACTERS - 1).trimEnd()}…`;
}

export function formatPastedTextContext({
  label,
  text,
}: PastedTextContext): string {
  const safeLabel = label.replace(/[\r\n[\]]/g, " ").trim() || "Pasted text";
  return `[pasted_text: ${safeLabel}]\n${text}\n[/pasted_text]`;
}

export function buildRequestWithPastedText({
  message,
  parts,
  pastedTexts,
}: {
  message: string;
  parts: ChatMessagePart[];
  pastedTexts?: PastedTextContext[];
}): { message?: string; parts?: ChatMessagePart[] } {
  if (!pastedTexts || pastedTexts.length === 0) {
    return {
      message,
      parts: parts.length > 0 ? parts : undefined,
    };
  }

  return {
    // The chat service intentionally prefers `message` over text parts.
    // Omitting it here makes every structured pasted-text part available to
    // the model instead of silently dropping it behind the short UI prompt.
    message: undefined,
    parts: [
      { type: "text", text: message },
      ...pastedTexts.map(
        (pastedText): ChatMessagePart => ({
          type: "text",
          text: formatPastedTextContext(pastedText),
        })
      ),
      ...parts,
    ],
  };
}
