import { t } from "@renderer/lib/i18n";
import {
  Airplane01Icon,
  Award01Icon,
  Book01Icon,
  Bookmark02Icon,
  Briefcase01Icon,
  Calendar01Icon,
  Camera01Icon,
  Chat01Icon,
  CodeSquareIcon,
  Diamond01Icon,
  FavouriteIcon,
  FireIcon,
  Flag01Icon,
  FlashIcon,
  Folder01Icon,
  Globe02Icon,
  Home03Icon,
  Idea01Icon,
  Key01Icon,
  Leaf01Icon,
  Location01Icon,
  LockIcon,
  Megaphone01Icon,
  MusicNote01Icon,
  PuzzleIcon,
  Rocket01Icon,
  Settings01Icon,
  Shield01Icon,
  SmileIcon,
  StarIcon,
  Target01Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";

/**
 * How a stroke icon becomes a filled one:
 * - "solid": every path is filled.
 * - "cutout": the first path is the filled shape and the rest are cut out of
 *   it, so details like a camera lens stay visible on any background.
 */
export type FolderIconFill = "solid" | "cutout";

export interface FolderIconOption {
  /** Stored on the folder's `icon` field, so keep these stable. */
  key: string;
  label: string;
  svg: IconSvgElement;
  fill: FolderIconFill;
}

export const DEFAULT_FOLDER_ICON = "folder";

export const FOLDER_ICONS: readonly FolderIconOption[] = [
  { key: "folder", label: t("Folder"), svg: Folder01Icon, fill: "solid" },
  { key: "star", label: t("Star"), svg: StarIcon, fill: "solid" },
  { key: "heart", label: t("Heart"), svg: FavouriteIcon, fill: "solid" },
  { key: "bookmark", label: t("Bookmark"), svg: Bookmark02Icon, fill: "solid" },
  { key: "flag", label: t("Flag"), svg: Flag01Icon, fill: "solid" },
  { key: "bolt", label: t("Bolt"), svg: FlashIcon, fill: "solid" },
  { key: "fire", label: t("Fire"), svg: FireIcon, fill: "solid" },
  { key: "diamond", label: t("Diamond"), svg: Diamond01Icon, fill: "solid" },
  { key: "home", label: t("Home"), svg: Home03Icon, fill: "cutout" },
  { key: "briefcase", label: t("Work"), svg: Briefcase01Icon, fill: "cutout" },
  { key: "target", label: t("Goal"), svg: Target01Icon, fill: "cutout" },
  { key: "code", label: t("Code"), svg: CodeSquareIcon, fill: "cutout" },
  { key: "globe", label: t("Globe"), svg: Globe02Icon, fill: "cutout" },
  { key: "camera", label: t("Camera"), svg: Camera01Icon, fill: "cutout" },
  { key: "location", label: t("Place"), svg: Location01Icon, fill: "cutout" },
  { key: "lock", label: t("Private"), svg: LockIcon, fill: "cutout" },
  { key: "people", label: t("People"), svg: UserGroupIcon, fill: "solid" },
  { key: "idea", label: t("Idea"), svg: Idea01Icon, fill: "solid" },
  { key: "book", label: t("Book"), svg: Book01Icon, fill: "solid" },
  { key: "music", label: t("Music"), svg: MusicNote01Icon, fill: "solid" },
  { key: "award", label: t("Award"), svg: Award01Icon, fill: "solid" },
  {
    key: "megaphone",
    label: t("Announce"),
    svg: Megaphone01Icon,
    fill: "solid",
  },
  { key: "rocket", label: t("Launch"), svg: Rocket01Icon, fill: "solid" },
  { key: "smile", label: t("Smile"), svg: SmileIcon, fill: "cutout" },
  {
    key: "settings",
    label: t("Settings"),
    svg: Settings01Icon,
    fill: "cutout",
  },
  { key: "puzzle", label: t("Puzzle"), svg: PuzzleIcon, fill: "solid" },
  { key: "leaf", label: t("Leaf"), svg: Leaf01Icon, fill: "solid" },
  { key: "airplane", label: t("Travel"), svg: Airplane01Icon, fill: "solid" },
  { key: "key", label: t("Key"), svg: Key01Icon, fill: "cutout" },
  { key: "shield", label: t("Shield"), svg: Shield01Icon, fill: "solid" },
  { key: "chat", label: t("Chat"), svg: Chat01Icon, fill: "solid" },
  { key: "calendar", label: t("Calendar"), svg: Calendar01Icon, fill: "solid" },
];

const BY_KEY = new Map(FOLDER_ICONS.map((option) => [option.key, option]));

/** The icon to draw a folder with. Unknown or empty values fall back to the folder. */
export function folderIconOption(
  key: string | null | undefined
): FolderIconOption {
  return (key && BY_KEY.get(key)) || BY_KEY.get(DEFAULT_FOLDER_ICON)!;
}
