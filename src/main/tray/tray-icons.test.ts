import { describe, expect, it } from "bun:test";
import { existsSync } from "node:fs";
import path from "node:path";
import type { TrayState } from "../../shared/types";
import { trayIconDirectories, trayIconSpec } from "./tray-icons";

const STATES: TrayState[] = [
  "idle",
  "meeting-soon",
  "recording",
  "processing",
  "error",
];
const ICON_DIR = path.join(
  import.meta.dir,
  "..",
  "..",
  "..",
  "assets",
  "icons"
);

describe("trayIconSpec", () => {
  it("ships an @1x and @2x file for every macOS state", () => {
    for (const state of STATES) {
      const { file } = trayIconSpec(state, "darwin");
      expect(existsSync(path.join(ICON_DIR, file))).toBe(true);
      expect(
        existsSync(path.join(ICON_DIR, file.replace(".png", "@2x.png")))
      ).toBe(true);
    }
  });

  it("gives each macOS state its own icon", () => {
    const files = STATES.map((state) => trayIconSpec(state, "darwin").file);
    expect(new Set(files).size).toBe(STATES.length);
  });

  it("uses template images on macOS except while recording", () => {
    for (const state of STATES) {
      expect(trayIconSpec(state, "darwin").template).toBe(
        state !== "recording"
      );
    }
  });

  it("uses the app icon on Windows, and the red mark while recording", () => {
    expect(trayIconSpec("idle", "win32")).toEqual({
      file: "app-icon.ico",
      template: false,
    });
    expect(trayIconSpec("recording", "win32").file).toBe("trayRecording.png");
    for (const state of STATES) {
      expect(
        existsSync(path.join(ICON_DIR, trayIconSpec(state, "win32").file))
      ).toBe(true);
    }
  });
});

describe("trayIconDirectories", () => {
  it("checks resources first, then the app bundle", () => {
    expect(
      trayIconDirectories({ resourcesPath: "/res", appPath: "/app" })
    ).toEqual([
      path.join("/res", "assets", "icons"),
      path.join("/app", "assets", "icons"),
    ]);
  });

  it("falls back to the app path alone outside a packaged build", () => {
    expect(trayIconDirectories({ appPath: "/repo" })).toEqual([
      path.join("/repo", "assets", "icons"),
    ]);
  });
});
