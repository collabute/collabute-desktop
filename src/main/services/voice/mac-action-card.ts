/** A held Mac action as the server sends it with a confirmation. */
export type MacActionConfirmation = {
  kind: string;
  title?: string;
  preview?: string;
};

/** Previews arrive capped (typed text at 300, scripts at 4000); this is a backstop. */
const PREVIEW_CAP = 4_200;

/**
 * What a Mac action waiting on a yes shows: its title, and the text it would
 * type, paste or run, whole, as plain text in the notch's scrolling box.
 * Line breaks show as ↵ at the line's end and tabs as ⇥, since a line break
 * can send or run. The server's own detail line gives way to it. Null for
 * other confirmations.
 */
export function macActionCard(
  confirmation: MacActionConfirmation | null | undefined
): { title: string; detail?: undefined; preview?: string } | null {
  if (confirmation?.kind !== "mac_action") return null;
  const title = (confirmation.title ?? "").trim();
  if (!title) return null;
  const preview = (confirmation.preview ?? "")
    .replace(/\r\n?|\n/g, "↵\n")
    .replace(/\t/g, "⇥")
    // eslint-disable-next-line no-control-regex -- control characters never reach the notch
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "")
    .trim();
  if (!preview) return { title, detail: undefined };
  const shown =
    preview.length > PREVIEW_CAP
      ? `${preview.slice(0, PREVIEW_CAP - 1)}…`
      : preview;
  return { title, detail: undefined, preview: shown };
}
