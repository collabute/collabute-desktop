import { describe, expect, test } from "bun:test";
import { sanitizeContextMenuItems } from "./context-menu-items";

describe("sanitizeContextMenuItems", () => {
  test("keeps well-formed items and separators between them", () => {
    expect(
      sanitizeContextMenuItems([
        { type: "separator" },
        { id: "open", label: "Open" },
        { type: "separator" },
        { type: "separator" },
        { id: "delete", label: "Delete…", enabled: false },
        { type: "separator" },
      ])
    ).toEqual([
      { id: "open", label: "Open", enabled: true },
      { type: "separator" },
      { id: "delete", label: "Delete…", enabled: false },
    ]);
  });

  test("drops malformed input", () => {
    expect(sanitizeContextMenuItems("nope")).toEqual([]);
    expect(
      sanitizeContextMenuItems([
        null,
        { id: 1, label: "x" },
        { id: "a" },
        { id: " ", label: "x" },
      ])
    ).toEqual([]);
  });

  test("bounds the count and lengths", () => {
    const many = Array.from({ length: 40 }, (_, i) => ({
      id: `id-${i}`,
      label: "x".repeat(500),
    }));
    const items = sanitizeContextMenuItems(many);
    expect(items).toHaveLength(24);
    const first = items[0];
    expect(first.type !== "separator" && first.label.length).toBe(120);
  });
});
