/**
 * Stand-in main entry for the Windows HUD smoke test's packaged-app check.
 *
 * CI builds the real app into app-build (MAIN_WINDOW_VITE_BUNDLE_DIR=app-build,
 * as release builds do), so the packaged app carries the real hud.html, its
 * assets and hud-preload.js. Then it bundles this file over
 * app-build/build/index.js, with the same build-time constants a release
 * main bundle gets, and packages with electron-builder (--win dir):
 *
 *   bun x esbuild scripts/windows-hud-packaged-probe.ts --bundle \
 *     --platform=node --format=cjs --external:electron --external:koffi \
 *     --define:MAIN_WINDOW_VITE_BUNDLE_DIR='"app-build"' \
 *     --define:MAIN_WINDOW_VITE_NAME='"main_window"' \
 *     --define:MAIN_WINDOW_VITE_DEV_SERVER_URL='""' \
 *     --outfile=app-build/build/index.js
 *
 * It isn't the app: the app's main entry needs a signed-in user, a gateway
 * and its own windows before anything drives the HUD. It does what the app
 * does for the HUD and nothing else: it registers collabute-app as a
 * privileged scheme with the app's privileges (src/main/index.ts) and drives
 * the app's own notchService singleton, whose WindowsHud uses the default
 * assets (defaultHudAssets: app.getAppPath() inside app.asar) and the HUD's
 * own session and protocol handler.
 *
 * The smoke test starts the packaged Collabute.exe with
 * COLLABUTE_HUD_PROBE_OUT set, with COLLABUTE_WINDOWS_HUD unset (the default:
 * on) and with it at 0 (off).
 * Without COLLABUTE_HUD_PROBE_OUT it exits at once.
 */
import { existsSync, writeFileSync } from "node:fs";
import * as electron from "electron";
import { notchService } from "../src/main/services/notch/notch-service";
import {
  defaultHudAssets,
  HUD_PAGE_FILE,
  HUD_PARTITION,
} from "../src/main/services/notch/windows-hud-electron";

/** The smoke test looks for this in app.asar before it starts the exe. */
export const HUD_PROBE_MARKER = "collabute-hud-packaged-probe-v1";

const out = process.env.COLLABUTE_HUD_PROBE_OUT;

interface HudProbeReport {
  marker: string;
  ok: boolean;
  error?: string;
  isPackaged: boolean;
  appPath: string;
  switch: string | null;
  assets?: ReturnType<typeof defaultHudAssets>;
  preloadExists?: boolean;
  available: boolean;
  windows: number;
  hudUrl?: string;
  ownSession?: boolean;
  card?: { width: number; height: number; shape: string; text: string } | null;
  views?: number;
  /** Card-black pixels in a capture of the HUD window. */
  darkPixels?: number;
  /** Bright pixels (text, buttons) in the same capture. */
  brightPixels?: number;
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function hudWindow(): Electron.BrowserWindow | null {
  return (
    electron.BrowserWindow.getAllWindows().find(
      (window) =>
        !window.isDestroyed() &&
        window.webContents.getURL().endsWith(HUD_PAGE_FILE)
    ) ?? null
  );
}

async function probe(report: HudProbeReport): Promise<void> {
  report.assets = defaultHudAssets();
  report.preloadExists = existsSync(report.assets.preloadPath);
  notchService.setState({
    kind: "speaking",
    title: "Send the deck to Dana?",
    detail: "Packaged build check.",
    actions: [
      { id: "stop", label: "Stop" },
      { id: "confirm", label: "Send", style: "primary" },
    ],
  });
  // Up to 20 s for the window, the page and the card to settle.
  for (let i = 0; i < 100; i += 1) {
    const window = hudWindow();
    if (window?.isVisible()) {
      const card = (await window.webContents.executeJavaScript(
        `(() => {
          const card = document.querySelector('.card');
          if (!card) return null;
          const r = card.getBoundingClientRect();
          return { width: r.width, height: r.height, shape: card.dataset.shape || '', text: card.innerText.slice(0, 120) };
        })()`,
        true
      )) as HudProbeReport["card"];
      if (card && card.width >= 400 && card.height > 60) break;
    }
    await sleep(200);
  }
  await sleep(700);
  const window = hudWindow();
  report.available = notchService.isAvailable();
  report.windows = electron.BrowserWindow.getAllWindows().length;
  if (!window) return;
  report.hudUrl = window.webContents.getURL();
  report.ownSession =
    window.webContents.session ===
      electron.session.fromPartition(HUD_PARTITION) &&
    window.webContents.session !== electron.session.defaultSession;
  report.card = (await window.webContents.executeJavaScript(
    `(() => {
      const card = document.querySelector('.card');
      if (!card) return null;
      const r = card.getBoundingClientRect();
      return { width: r.width, height: r.height, shape: card.dataset.shape || '', text: card.innerText.slice(0, 120) };
    })()`,
    true
  )) as HudProbeReport["card"];
  report.views = (await window.webContents.executeJavaScript(
    "window.__collabuteHudStats ? window.__collabuteHudStats.views : 0",
    true
  )) as number;
  const image = await window.webContents.capturePage();
  const bitmap = image.toBitmap();
  let dark = 0;
  let bright = 0;
  for (let i = 0; i + 3 < bitmap.length; i += 4) {
    const high = Math.max(bitmap[i], bitmap[i + 1], bitmap[i + 2]);
    if (bitmap[i + 3] > 200 && high <= 14) dark += 1;
    if (bitmap[i + 3] > 200 && high >= 140) bright += 1;
  }
  report.darkPixels = dark;
  report.brightPixels = bright;
}

if (!out) {
  electron.app.exit(0);
} else {
  // As src/main/index.ts registers it.
  electron.protocol.registerSchemesAsPrivileged([
    {
      scheme: "collabute-app",
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true,
      },
    },
  ]);
  electron.app.on("window-all-closed", () => {});
  void electron.app.whenReady().then(async () => {
    const report: HudProbeReport = {
      marker: HUD_PROBE_MARKER,
      ok: false,
      isPackaged: electron.app.isPackaged,
      appPath: electron.app.getAppPath(),
      switch: process.env.COLLABUTE_WINDOWS_HUD ?? null,
      available: false,
      windows: 0,
    };
    try {
      await probe(report);
      report.ok = true;
    } catch (error) {
      report.error =
        error instanceof Error ? (error.stack ?? error.message) : String(error);
    }
    notchService.stop();
    writeFileSync(out, JSON.stringify(report, null, 2));
    electron.app.exit(0);
  });
}
