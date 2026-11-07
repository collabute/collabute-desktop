import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// A fake Electron app whose userData can move, like index.ts moves it.
const fakeApp = {
  isPackaged: true,
  userData: "",
  appPath: "",
  getPath(name: string) {
    if (name !== "userData") throw new Error(`unexpected getPath(${name})`);
    return this.userData;
  },
  getAppPath() {
    return this.appPath;
  },
  getVersion: () => "1.0.0",
};

const feedUrls: string[] = [];
const fakeAutoUpdater = {
  autoDownload: true,
  autoInstallOnAppQuit: false,
  disableDifferentialDownload: true,
  logger: null as unknown,
  updateConfigPath: undefined as string | undefined,
  on: () => fakeAutoUpdater,
  once: () => fakeAutoUpdater,
  removeListener: () => fakeAutoUpdater,
  setFeedURL: (options: { url: string }) => {
    feedUrls.push(options.url);
  },
  checkForUpdates: async () => {
    throw new Error("offline in tests");
  },
};

// bun's module mocks are process-wide, so stub every electron export the
// main process imports (see storage.test.ts).
mock.module("electron", () => ({
  BrowserWindow: { getAllWindows: () => [], getFocusedWindow: () => null },
  Menu: {},
  Notification: class {},
  Tray: class {},
  WebContentsView: class {},
  clipboard: {},
  desktopCapturer: {},
  dialog: { showMessageBox: async () => ({ response: 1 }) },
  ipcMain: { handle: () => {}, on: () => {} },
  nativeImage: {},
  net: {},
  session: {},
  shell: { openExternal: async () => {} },
  systemPreferences: {},
  safeStorage: { isEncryptionAvailable: () => false },
  app: fakeApp,
}));
mock.module("electron-updater", () => ({ autoUpdater: fakeAutoUpdater }));

const { UpdaterService } = await import("./updater");

const FEED = "https://updates.example.com/production";
let root = "";
let defaultUserData = "";
let finalUserData = "";
const envKeys = [
  "COLLABUTE_UPDATE_URL",
  "COLLABUTE_UPDATE_BASE_URL",
  "COLLABUTE_RELEASE_ENV",
] as const;
const savedEnv: Record<string, string | undefined> = {};

function filesUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true }).map(String);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "collabute-updater-"));
  defaultUserData = join(root, "Collabute");
  finalUserData = join(root, "Collabute-Dev");
  mkdirSync(defaultUserData);
  fakeApp.userData = defaultUserData;
  fakeApp.appPath = join(root, "app");
  fakeApp.isPackaged = true;
  feedUrls.length = 0;
  fakeAutoUpdater.updateConfigPath = undefined;
  for (const key of envKeys) savedEnv[key] = process.env[key];
  delete process.env.COLLABUTE_UPDATE_BASE_URL;
  delete process.env.COLLABUTE_RELEASE_ENV;
  process.env.COLLABUTE_UPDATE_URL = FEED;
});

afterEach(() => {
  for (const key of envKeys) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  rmSync(root, { recursive: true, force: true });
});

describe("UpdaterService", () => {
  test("does nothing on disk until initialize()", async () => {
    const updater = new UpdaterService();
    expect(filesUnder(defaultUserData)).toEqual([]);
    expect(feedUrls).toEqual([]);

    // A check before initialize() is a no-op, not a write.
    const status = await updater.checkForUpdates(true);
    expect(status).toEqual({ status: "idle" });
    expect(filesUnder(defaultUserData)).toEqual([]);
  });

  test("writes into the final userData once initialized, never the default", () => {
    const updater = new UpdaterService();
    fakeApp.userData = finalUserData; // index.ts: app.setPath("userData", ...)
    updater.initialize();
    updater.initialize(); // idempotent

    const configPath = join(finalUserData, "updater", "app-update.yml");
    expect(existsSync(configPath)).toBe(true);
    expect(fakeAutoUpdater.updateConfigPath).toBe(configPath);
    expect(filesUnder(defaultUserData)).toEqual([]);
    expect(feedUrls).toEqual([FEED]);
  });

  test("production writes the same runtime config as before", () => {
    const updater = new UpdaterService();
    updater.initialize();

    const configPath = join(defaultUserData, "updater", "app-update.yml");
    expect(readFileSync(configPath, "utf-8")).toBe(
      [
        "provider: generic",
        'url: "https://updates.example.com/production"',
        "channel: latest",
        "updaterCacheDirName: Collabute-updater",
        "",
      ].join("\n")
    );
    expect(fakeAutoUpdater.autoDownload).toBe(false);
    expect(fakeAutoUpdater.autoInstallOnAppQuit).toBe(true);
  });

  test("development (unpackaged) runs write nothing", async () => {
    fakeApp.isPackaged = false;
    const updater = new UpdaterService();
    updater.initialize();
    const status = await updater.checkForUpdates(true);

    expect(status).toEqual({ status: "not-available" });
    expect(filesUnder(defaultUserData)).toEqual([]);
    expect(feedUrls).toEqual([]);
  });
});
