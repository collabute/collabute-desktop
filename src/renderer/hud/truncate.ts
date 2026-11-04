/**
 * Cuts the start off a line so its end fits `maxWidth`, marking the cut
 * with "…": a live caption keeps its newest words in view. `measure` returns
 * a string's width in the caption's font.
 */
export function truncateHead(
  text: string,
  maxWidth: number,
  measure: (value: string) => number
): string {
  if (measure(text) <= maxWidth) return text;
  const chars = Array.from(text);
  // The longest tail that fits with the ellipsis in front of it.
  let low = 0;
  let high = chars.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    const candidate = `…${chars.slice(mid).join("").trimStart()}`;
    if (measure(candidate) <= maxWidth) high = mid;
    else low = mid + 1;
  }
  const tail = chars.slice(low).join("").trimStart();
  return tail ? `…${tail}` : "…";
}
