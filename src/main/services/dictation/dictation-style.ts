import { execFile } from "node:child_process";
import { parseLsappinfoName } from "../voice/context-snapshot";
import type { DictationStyle } from "./local-clean";

export interface FrontmostApp {
  app?: string;
  bundleId?: string;
}

const CODE_BUNDLES = new Set([
  "com.microsoft.vscode",
  "com.microsoft.vscodeinsiders",
  "com.vscodium",
  "com.todesktop.230313mzl4w4u92", // Cursor
  "com.exafunction.windsurf",
  "dev.zed.zed",
  "dev.zed.zed-preview",
  "com.apple.dt.xcode",
  "com.sublimetext.4",
  "com.sublimetext.3",
  "com.panic.nova",
  "com.apple.terminal",
  "com.googlecode.iterm2",
  "dev.warp.warp-stable",
  "com.mitchellh.ghostty",
  "net.kovidgoyal.kitty",
  "org.alacritty",
  "io.alacritty",
  "com.github.wez.wezterm",
]);
const CODE_BUNDLE_PREFIXES = ["com.jetbrains.", "com.google.android.studio"];

const CASUAL_BUNDLES = new Set([
  "com.tinyspeck.slackmacgap",
  "com.apple.mobilesms",
  "net.whatsapp.whatsapp",
  "desktop.whatsapp",
  "com.hnc.discord",
  "ru.keepcoder.telegram",
  "org.telegram.desktop",
  "org.whispersystems.signal-desktop",
  "com.facebook.archon",
]);

const FORMAL_BUNDLES = new Set([
  "com.apple.mail",
  "com.apple.notes",
  "com.microsoft.word",
  "com.microsoft.outlook",
  "com.apple.iwork.pages",
  "com.superhuman.electron",
]);

const CODE_NAMES = new Set([
  "code",
  "visual studio code",
  "cursor",
  "windsurf",
  "zed",
  "xcode",
  "terminal",
  "iterm",
  "iterm2",
  "warp",
  "ghostty",
  "kitty",
  "alacritty",
  "wezterm",
  "sublime text",
  "nova",
  "intellij idea",
  "pycharm",
  "webstorm",
  "goland",
  "rider",
  "android studio",
]);
const CASUAL_NAMES = new Set([
  "slack",
  "messages",
  "whatsapp",
  "discord",
  "telegram",
  "signal",
  "messenger",
]);
const FORMAL_NAMES = new Set([
  "mail",
  "notes",
  "microsoft word",
  "word",
  "microsoft outlook",
  "outlook",
  "pages",
  "google docs",
  "docs",
  "superhuman",
]);

/** How the dictated text should read, from the app it goes into. */
export function styleForApp(app: FrontmostApp): DictationStyle {
  const bundle = app.bundleId?.trim().toLowerCase() ?? "";
  if (bundle) {
    if (
      CODE_BUNDLES.has(bundle) ||
      CODE_BUNDLE_PREFIXES.some((p) => bundle.startsWith(p))
    ) {
      return "code";
    }
    if (CASUAL_BUNDLES.has(bundle)) return "casual";
    if (FORMAL_BUNDLES.has(bundle)) return "formal";
  }
  const name = app.app?.trim().toLowerCase() ?? "";
  if (CODE_NAMES.has(name)) return "code";
  if (CASUAL_NAMES.has(name)) return "casual";
  if (FORMAL_NAMES.has(name)) return "formal";
  return "default";
}

/** `bundleID="com.apple.mail"` (or `"CFBundleIdentifier"="com.apple.mail"`). */
export function parseLsappinfoBundleId(output: string): string | undefined {
  const match =
    output.match(/\bbundleID\s*=\s*"([^"]+)"/) ??
    output.match(/"CFBundleIdentifier"\s*=\s*"([^"]+)"/);
  const value = match?.[1]?.trim();
  return value && value !== "[ NULL ]" ? value : undefined;
}

/**
 * The app in front as dictation starts (the one the text is pasted into).
 * lsappinfo needs no extra permission and answers in a few milliseconds.
 */
export function captureFrontmostApp(): Promise<FrontmostApp> {
  if (process.platform !== "darwin") return Promise.resolve({});
  return new Promise((resolve) => {
    execFile(
      "/bin/sh",
      ["-c", 'lsappinfo info "$(lsappinfo front)"'],
      { timeout: 500 },
      (error, stdout) => {
        if (error) return resolve({});
        const app = parseLsappinfoName(stdout);
        if (app === "Collabute") return resolve({});
        const bundleId = parseLsappinfoBundleId(stdout);
        resolve({
          ...(app ? { app } : {}),
          ...(bundleId ? { bundleId } : {}),
        });
      }
    );
  });
}
