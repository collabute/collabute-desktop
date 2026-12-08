import { PREVIEW_MAX, visibleText } from "../../../shared/visible-text";

/** A held Mac action as the server sends it with a confirmation. */
export type MacActionConfirmation = {
  kind: string;
  title?: string;
  preview?: string;
};

/**
 * What a Mac action waiting on a yes shows: its title, and the text it would
 * type, paste or run, whole, as plain text in the notch's scrolling box.
 * The executor already marks line breaks that press Return (↵); whatever
 * arrives, control characters and Unicode direction or format controls
 * show as escapes, so nothing in it is hidden or reordered. The server's own
 * detail line gives way to it. Null for other confirmations.
 */
export function macActionCard(
  confirmation: MacActionConfirmation | null | undefined
): { title: string; detail?: undefined; preview?: string } | null {
  if (confirmation?.kind !== "mac_action") return null;
  const title = visibleText((confirmation.title ?? "").trim()).replace(
    /\n/g,
    " "
  );
  if (!title) return null;
  const preview = visibleText((confirmation.preview ?? "").trim(), {
    cap: PREVIEW_MAX,
  });
  return preview
    ? { title, detail: undefined, preview }
    : { title, detail: undefined };
}
