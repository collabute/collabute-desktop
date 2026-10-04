const MAX_DICTATION_CHARS = 20_000;

export function normalizeDictationText(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  return text.slice(0, MAX_DICTATION_CHARS);
}
