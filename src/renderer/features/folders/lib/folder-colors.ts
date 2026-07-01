/**
 * Dark mode pastel colors for folders.
 * Darker, muted tones that read well on dark backgrounds.
 */
export const FOLDER_COLORS = [
  "#5B83B8", // blue
  "#5B987B", // green
  "#8A7799", // lavender
  "#A47575", // rose
  "#A48856", // amber
  "#4B95A9", // cyan
  "#997A8D", // pink
  "#6A6C99", // indigo
] as const;

export type FolderColor = (typeof FOLDER_COLORS)[number];

export const DEFAULT_FOLDER_COLOR = FOLDER_COLORS[0];

export function isValidFolderColor(hex: string): hex is FolderColor {
  return (FOLDER_COLORS as readonly string[]).includes(hex);
}
