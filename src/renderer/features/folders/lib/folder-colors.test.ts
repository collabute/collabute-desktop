import { describe, expect, it } from "bun:test";
import {
  DEFAULT_FOLDER_COLOR,
  FOLDER_COLORS,
  folderColorName,
  folderDisplayColor,
} from "./folder-colors";

describe("folder colors", () => {
  it("draws every stored color from the theme palette", () => {
    const tokens = FOLDER_COLORS.map(folderDisplayColor);
    expect(tokens.every((token) => token.startsWith("var(--speaker-"))).toBe(true);
    expect(new Set(tokens).size).toBe(FOLDER_COLORS.length);
  });

  it("keeps colors it does not know, and falls back for missing ones", () => {
    expect(folderDisplayColor("#123456")).toBe("#123456");
    expect(folderDisplayColor(null)).toBe(folderDisplayColor(DEFAULT_FOLDER_COLOR));
  });

  it("names colors for people, not as hex", () => {
    expect(folderColorName("#5B987B")).toBe("Mint");
  });
});
