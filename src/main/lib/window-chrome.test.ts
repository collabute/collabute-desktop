import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  APP_BACKGROUND,
  hidesMenuBars,
  mainWindowChrome,
} from "./window-chrome";

describe("mainWindowChrome", () => {
  it("keeps the Mac window exactly as it was, in both themes", () => {
    const mac = {
      transparent: true,
      titleBarStyle: "hiddenInset",
      vibrancy: "sidebar",
      visualEffectState: "active",
      backgroundColor: "#00000000",
    };
    expect(mainWindowChrome("darwin", true)).toStrictEqual(mac);
    expect(mainWindowChrome("darwin", false)).toStrictEqual(mac);
  });

  for (const platform of ["win32", "linux"] as const) {
    it(`gives ${platform} the native title bar and an opaque themed background`, () => {
      const dark = mainWindowChrome(platform, true);
      expect(dark).toStrictEqual({
        frame: true,
        transparent: false,
        backgroundColor: "#0d0d0d",
      });
      expect(mainWindowChrome(platform, false).backgroundColor).toBe(
        "#f4f0f6"
      );
      expect(dark).not.toHaveProperty("titleBarStyle");
      expect(dark).not.toHaveProperty("vibrancy");
      expect(dark).not.toHaveProperty("visualEffectState");
    });
  }

  it("matches --background in the renderer's stylesheet", () => {
    const css = readFileSync(
      path.join(import.meta.dir, "../../renderer/index.css"),
      "utf8"
    );
    const backgroundIn = (selector: string) => {
      const block = css.slice(css.indexOf(selector));
      return /--background:\s*(#[0-9a-f]{6})/i.exec(block)?.[1]?.toLowerCase();
    };
    expect(backgroundIn('[data-theme="dark"]')).toBe(APP_BACKGROUND.dark);
    expect(backgroundIn('[data-theme="light"]')).toBe(APP_BACKGROUND.light);
  });
});

describe("hidesMenuBars", () => {
  it("leaves the Mac's menu alone and hides the bar elsewhere", () => {
    expect(hidesMenuBars("darwin")).toBe(false);
    expect(hidesMenuBars("win32")).toBe(true);
    expect(hidesMenuBars("linux")).toBe(true);
  });
});
