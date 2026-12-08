/**
 * How an approval shows what a Mac action would type, paste or run: all of
 * it, nothing hidden. Shared by the executor (which builds the preview),
 * the notch and the chat card (which show it, whatever the server sent).
 */

/**
 * The longest preview an approval carries. What runs is shown whole (at
 * most 4000 characters, more once escaped and marked), so nothing that
 * shows a preview may cut it shorter than this.
 */
export const PREVIEW_MAX = 6_000;

/** Unicode format and direction controls: they hide or reorder text. */
const INVISIBLE =
  /[\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
// eslint-disable-next-line no-control-regex -- showing control characters is the point
const CONTROL = /[\u0000-\u0008\u000B-\u001F\u007F]/g;

/**
 * Text as an approval shows it: exactly what would be typed, pasted or run,
 * with nothing hidden. Control characters and Unicode direction/format
 * controls show as escapes (\u202E), tabs as \t, \r as \r; with
 * `returns`, each line break as ↵ (Return is pressed there). Runs of more
 * than 2 blank lines show as "(N blank lines)". With `cap`, the first `cap`
 * characters and "… (+N more characters)".
 */
export function visibleText(
  text: string,
  options: { returns?: boolean; cap?: number } = {}
): string {
  const cap = options.cap ?? Infinity;
  const body = text.length > cap ? text.slice(0, cap) : text;
  const escape = (char: string) =>
    `\\u${char.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}`;
  const shown = body
    .replace(/\t/g, "\\t")
    .replace(/\r/g, "\\r")
    .replace(CONTROL, escape)
    .replace(INVISIBLE, escape);
  const lines = shown.split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; ) {
    if (lines[i].trim() === "") {
      let end = i;
      while (end < lines.length && lines[end].trim() === "") end += 1;
      const run = end - i;
      if (run > 2) {
        out.push(`(${run} blank lines)`);
        i = end;
        continue;
      }
    }
    out.push(lines[i]);
    i += 1;
  }
  let result = options.returns ? out.join("↵\n") : out.join("\n");
  if (text.length > cap) result += `… (+${text.length - cap} more characters)`;
  return result;
}

/** "(42 lines, 1203 characters)": how much an approval covers, said in its title. */
export function textSize(text: string): string {
  const lines = text.split(/\r\n|\r|\n/).length;
  return `(${lines} line${lines === 1 ? "" : "s"}, ${text.length} character${text.length === 1 ? "" : "s"})`;
}
