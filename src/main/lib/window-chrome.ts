import type { BrowserWindowConstructorOptions } from "electron";

/**
 * The app's `--background` (src/renderer/index.css). html, body and #root are
 * transparent, so off the Mac the window's own background is what shows.
 */
export const APP_BACKGROUND = {
  dark: "#0d0d0d",
  light: "#f4f0f6",
} as const;

export type MainWindowChrome = Pick<
  BrowserWindowConstructorOptions,
  | "transparent"
  | "titleBarStyle"
  | "vibrancy"
  | "visualEffectState"
  | "backgroundColor"
  | "frame"
>;

/** Opaque window background for the current theme. */
export function appBackgroundColor(prefersDark: boolean): string {
  return prefersDark ? APP_BACKGROUND.dark : APP_BACKGROUND.light;
}

/**
 * How the main window is framed. The Mac keeps its see-through sidebar and
 * inset traffic lights. Everywhere else the window gets the system's own
 * title bar: it moves, resizes and has minimise, maximise and close, which a
 * transparent, frameless window on Windows has none of.
 */
export function mainWindowChrome(
  platform: NodeJS.Platform,
  prefersDark: boolean
): MainWindowChrome {
  if (platform === "darwin") {
    return {
      transparent: true,
      titleBarStyle: "hiddenInset",
      vibrancy: "sidebar",
      visualEffectState: "active",
      backgroundColor: "#00000000",
    };
  }
  return {
    frame: true,
    transparent: false,
    backgroundColor: appBackgroundColor(prefersDark),
  };
}

/** Whether the main window's background follows the theme (non-Mac only). */
export function mainWindowHasOpaqueBackground(
  platform: NodeJS.Platform
): boolean {
  return platform !== "darwin";
}

/**
 * Whether windows hide their menu bar. On Windows and Linux an application
 * menu becomes a bar inside every framed window. The menu has to stay, or its
 * keyboard shortcuts go with it (zoom, full screen, close), so only the bar
 * is hidden. autoHideMenuBar stays off: with it, Alt (part of Flow's
 * shortcut) would bring the bar back.
 */
export function hidesMenuBars(platform: NodeJS.Platform): boolean {
  return platform !== "darwin";
}
