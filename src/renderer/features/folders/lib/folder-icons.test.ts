import { describe, expect, it } from "bun:test";
import { DEFAULT_FOLDER_ICON, FOLDER_ICONS, folderIconOption } from "./folder-icons";
import { sortFolders } from "./folder-order";
import type { Folder } from "@shared/types";

describe("folder icons", () => {
  it("gives every icon a unique key that fits the stored field", () => {
    const keys = FOLDER_ICONS.map((option) => option.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.every((key) => key.length <= 50)).toBe(true);
  });

  it("falls back to the folder for empty or unknown icons", () => {
    expect(folderIconOption(null).key).toBe(DEFAULT_FOLDER_ICON);
    expect(folderIconOption("not-an-icon").key).toBe(DEFAULT_FOLDER_ICON);
    expect(folderIconOption("rocket").key).toBe("rocket");
  });
});

describe("folder order", () => {
  const folder = (id: string, sortOrder: number, pinned?: boolean) =>
    ({ id, sortOrder, pinned }) as Folder;

  it("puts pinned folders first, each group in saved order", () => {
    const sorted = sortFolders([
      folder("a", 0),
      folder("b", 3, true),
      folder("c", 1, true),
      folder("d", 2),
    ]);
    expect(sorted.map((f) => f.id)).toEqual(["c", "b", "a", "d"]);
  });
});
