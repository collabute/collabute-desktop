import { describe, expect, it } from "bun:test";
import { pasteNotice } from "./paste-notice";

const t = (source: string) => source;

describe("pasteNotice", () => {
  it("keeps the Mac's copied notice as it was", () => {
    expect(pasteNotice("copied", "darwin", t)).toEqual({
      title: "Dictation copied",
      body: "Press ⌘V to paste it. Accessibility access lets Collabute paste for you.",
    });
  });

  it("on Windows says Ctrl+V and never ⌘V or Accessibility", () => {
    const notice = pasteNotice("copied", "win32", t);
    expect(notice?.title).toBe("Dictation copied");
    expect(notice?.body).toContain("Ctrl+V");
    expect(notice?.body).not.toMatch(/⌘|Accessibility/);
  });

  it("tells the user where the words are when nothing could be pasted", () => {
    const notice = pasteNotice("failed", "win32", t);
    expect(notice?.title).toBe("Dictation not pasted");
    expect(notice?.body).toContain("Dictation");
    expect(notice?.body).not.toMatch(/⌘|Accessibility/);
  });

  it("says nothing when the paste worked", () => {
    expect(pasteNotice("pasted", "win32", t)).toBeNull();
    expect(pasteNotice("empty", "darwin", t)).toBeNull();
  });
});
