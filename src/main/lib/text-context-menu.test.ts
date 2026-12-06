import { describe, expect, mock, test } from "bun:test";

mock.module("electron", () => ({ Menu: { buildFromTemplate: () => ({}) } }));

const { buildTextContextMenuTemplate } = await import("./text-context-menu");

const flags = {
  canUndo: false,
  canRedo: false,
  canCut: true,
  canCopy: true,
  canPaste: true,
  canDelete: true,
  canSelectAll: true,
  canEditRichly: false,
};

const base = {
  isEditable: false,
  selectionText: "",
  editFlags: flags,
  misspelledWord: "",
  dictionarySuggestions: [] as string[],
};

describe("buildTextContextMenuTemplate", () => {
  test("nothing for plain chrome", () => {
    expect(buildTextContextMenuTemplate(base, () => {})).toEqual([]);
  });

  test("copy for selected text", () => {
    const roles = buildTextContextMenuTemplate(
      { ...base, selectionText: "hello" },
      () => {}
    ).map((item) => item.role);
    // Labels come from the app's translations, not Electron's English.
    expect(roles).toEqual(["copy"]);
  });

  test("edit menu with spelling fixes in a field", () => {
    const replace = mock(() => {});
    const template = buildTextContextMenuTemplate(
      {
        ...base,
        isEditable: true,
        misspelledWord: "teh",
        dictionarySuggestions: ["the", "ten"],
      },
      replace
    );
    expect(
      template.map((item) => item.role ?? item.label ?? item.type)
    ).toEqual([
      "the",
      "ten",
      "separator",
      "cut",
      "copy",
      "paste",
      "separator",
      "selectAll",
    ]);
    // Labels come from the app's translations, not Electron's English.
    expect(
      template.filter((item) => item.role).every((item) => item.label)
    ).toBe(true);
    template[0].click?.({} as never, undefined, {} as never);
    expect(replace).toHaveBeenCalledWith("the");
  });
});
