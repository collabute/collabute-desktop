/** A held Mac action as the server sends it with a confirmation. */
export type MacActionConfirmation = {
  kind: string;
  title?: string;
  preview?: string;
};

const PREVIEW_CAP = 300;

/**
 * What a Mac action waiting on a yes shows: its title, and the text it would
 * type, paste or run in quotes, as plain text. Line breaks and tabs show as
 * ↵ and ⇥, since a line break can send. Null for other confirmations.
 */
export function macActionCard(
  confirmation: MacActionConfirmation | null | undefined
): { title: string; detail?: string } | null {
  if (confirmation?.kind !== "mac_action") return null;
  const title = (confirmation.title ?? "").trim();
  if (!title) return null;
  const preview = (confirmation.preview ?? "")
    .replace(/\r?\n/g, " ↵ ")
    .replace(/\t/g, " ⇥ ")
    // eslint-disable-next-line no-control-regex -- control characters never reach the notch
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim();
  if (!preview) return { title };
  const clipped =
    preview.length > PREVIEW_CAP
      ? `${preview.slice(0, PREVIEW_CAP - 1)}…`
      : preview;
  return { title, detail: `“${clipped}”` };
}
