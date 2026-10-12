import type { Folder } from "@shared/types";

/** Pinned folders first, then each group by its saved order. */
export function sortFolders(folders: Folder[]): Folder[] {
  return [...folders].sort(
    (a, b) =>
      Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
      a.sortOrder - b.sortOrder
  );
}
