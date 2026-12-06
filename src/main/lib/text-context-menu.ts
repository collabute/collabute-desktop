import type {
  ContextMenuParams,
  MenuItemConstructorOptions,
  WebContents,
} from "electron";
import { Menu } from "electron";
import { tMain } from "../i18n";

type TextMenuParams = Pick<
  ContextMenuParams,
  | "isEditable"
  | "selectionText"
  | "editFlags"
  | "misspelledWord"
  | "dictionarySuggestions"
>;

/**
 * The menu a native Mac app shows when you right-click text: spelling fixes,
 * then Cut / Copy / Paste in a field, or Copy on selected text. Empty when
 * there's nothing text-like under the cursor (rows build their own menus).
 */
export function buildTextContextMenuTemplate(
  params: TextMenuParams,
  replaceMisspelling: (word: string) => void
): MenuItemConstructorOptions[] {
  const hasSelection = params.selectionText.trim().length > 0;
  if (!params.isEditable && !hasSelection) return [];

  const template: MenuItemConstructorOptions[] = [];
  if (params.isEditable && params.misspelledWord) {
    for (const suggestion of params.dictionarySuggestions.slice(0, 5)) {
      template.push({
        label: suggestion,
        click: () => replaceMisspelling(suggestion),
      });
    }
    if (template.length > 0) template.push({ type: "separator" });
  }

  if (params.isEditable) {
    template.push(
      { role: "cut", label: tMain("Cut"), enabled: params.editFlags.canCut },
      { role: "copy", label: tMain("Copy"), enabled: params.editFlags.canCopy },
      {
        role: "paste",
        label: tMain("Paste"),
        enabled: params.editFlags.canPaste,
      },
      { type: "separator" },
      {
        role: "selectAll",
        label: tMain("Select All"),
        enabled: params.editFlags.canSelectAll,
      }
    );
  } else {
    template.push({
      role: "copy",
      label: tMain("Copy"),
      enabled: params.editFlags.canCopy,
    });
  }
  return template;
}

/** Right-click on text shows the native edit menu in every app window. */
export function installTextContextMenu(contents: WebContents): void {
  contents.on("context-menu", (_event, params) => {
    const template = buildTextContextMenuTemplate(params, (word) =>
      contents.replaceMisspelling(word)
    );
    if (template.length === 0) return;
    Menu.buildFromTemplate(template).popup();
  });
}
