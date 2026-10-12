import { t } from "@renderer/lib/i18n";
/**
 * The folder colors people can pick. These hex values are what the backend
 * stores, so they're IDs as much as colors: render them with
 * `folderDisplayColor`, which maps each one to the theme's palette.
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

/** Each stored color as a palette color that follows Night and Paper. */
const FOLDER_DISPLAY: Record<FolderColor, { token: string; name: string }> = {
  "#5B83B8": { token: "var(--speaker-4)", name: t("Sky") },
  "#5B987B": { token: "var(--speaker-2)", name: t("Mint") },
  "#8A7799": { token: "var(--speaker-1)", name: t("Lavender") },
  "#A47575": { token: "var(--speaker-5)", name: t("Rose") },
  "#A48856": { token: "var(--speaker-6)", name: t("Sand") },
  "#4B95A9": { token: "var(--speaker-8)", name: t("Teal") },
  "#997A8D": { token: "var(--speaker-7)", name: t("Lilac") },
  "#6A6C99": { token: "var(--speaker-3)", name: t("Peach") },
};

/** The color to draw a folder in. Unknown values are drawn as stored. */
export function folderDisplayColor(stored: string | null | undefined): string {
  if (!stored) return FOLDER_DISPLAY[DEFAULT_FOLDER_COLOR].token;
  return isValidFolderColor(stored) ? FOLDER_DISPLAY[stored].token : stored;
}

export function folderColorName(stored: string): string {
  return isValidFolderColor(stored) ? FOLDER_DISPLAY[stored].name : stored;
}
