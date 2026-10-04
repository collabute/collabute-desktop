export function appendPrefill(current: string, prefill: string): string {
  if (current.length === 0) return prefill;
  const separator = current.endsWith("\n") ? "" : "\n\n";
  return `${current}${separator}${prefill}`;
}
