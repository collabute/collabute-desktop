/** "IN_PROGRESS" → "In progress"; leaves ordinary text alone. */
export function humanizeEnum(value: string): string {
  if (!/^[A-Z][A-Z0-9_]+$/.test(value)) return value;
  const words = value.toLowerCase().replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
