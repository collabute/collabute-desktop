#!/usr/bin/env bun
/**
 * Checks a private Windows test build (.github/workflows/windows-test-build.yml)
 * before it is handed to a tester:
 *
 * - its main bundle talks to DEV (api-dev.collabute.ai), never production;
 * - it has no update feed: nothing baked in, no app-update.yml in its
 *   resources and no latest.yml beside the installer, so it can never update
 *   itself to a release;
 * - it sends no analytics: no PostHog key (phc_…) in any file of the app,
 *   main, preload and renderer bundles included, so PostHog (events,
 *   session replay, error reports, main-process logs) never starts;
 * - it ships no OpenCode package (a dev tool the app never runs), in
 *   app.asar or app.asar.unpacked;
 * - its installer and version say it is a test build;
 * - it installs under its own names: its Desktop and Start Menu shortcut,
 *   install folder, app id and uninstall entry all differ from the
 *   production Collabute's, so it can't overwrite or uninstall them. These
 *   are read from what the installer was really built with
 *   (scripts/windows-test-build-names.nsh) and from the packaged app, not
 *   from package.json.
 *
 *   bun run scripts/verify-windows-test-build.ts --app-build app-build
 *   bun run scripts/verify-windows-test-build.ts --release out/release
 *
 * --app-build checks the Vite output only (any OS). --release also checks
 * the packaged app (win-unpacked, app.asar) and the installer, and writes
 * SHA256SUMS.txt beside it. Exits 1 on any failure.
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

const DEV_API = "https://api-dev.collabute.ai";
const PRODUCTION_API = "https://api.collabute.ai";
/** The release feed's host (scripts/upload-release.ts). */
const RELEASE_FEED = /https?:\/\/[^\s"'`]*vercel-storage\.com/i;
const TEST_VERSION = /-wintest\.\d+$/;
/**
 * The main bundle inside app.asar. @electron/asar splits the paths it is given
 * on the platform's separator, so on Windows it must be looked up with
 * backslashes: build it with path.join, never a "/" literal.
 */
const MAIN_ENTRY = path.join("app-build", "build", "index.js");
/** A PostHog project key: "phc_" and its id. */
export const POSTHOG_KEY = /phc_[A-Za-z0-9]{8,}/;
/** Written by scripts/windows-test-build-names.nsh while makensis runs. */
export const INSTALLER_NAMES_FILE = "windows-installer-names.txt";

/** What a release (production) Collabute installs as on Windows. */
export const PRODUCTION_WINDOWS_NAMES = {
  productName: "Collabute",
  shortcutName: "Collabute",
  installFolder: "Collabute",
  appId: "com.collabute.desktop",
  /**
   * The uninstall entry's key: UUID v5 of the app id in electron-builder's
   * namespace (NsisTarget), checked against builder-util-runtime in the test.
   */
  appGuid: "d4703125-557d-5c46-8515-bd1a76fa2807",
} as const;

/** The names makensis was given, from INSTALLER_NAMES_FILE. */
export interface InstallerNames {
  productName: string;
  productFilename: string;
  /** %LOCALAPPDATA%\Programs\<this> (oneClick: false, per user). */
  installFolder: string;
  /** Desktop\<this>.lnk and Start Menu\Programs\<this>.lnk. */
  shortcutName: string;
  appId: string;
  appGuid: string;
  uninstallDisplayName: string;
}

const NAME_KEYS: Record<keyof InstallerNames, string> = {
  productName: "PRODUCT_NAME",
  productFilename: "PRODUCT_FILENAME",
  installFolder: "APP_FILENAME",
  shortcutName: "SHORTCUT_NAME",
  appId: "APP_ID",
  appGuid: "APP_GUID",
  uninstallDisplayName: "UNINSTALL_DISPLAY_NAME",
};

/** `KEY=value` lines → names; null when any is missing or empty. */
export function parseInstallerNames(text: string): InstallerNames | null {
  const values = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const index = line.indexOf("=");
    if (index > 0) values.set(line.slice(0, index), line.slice(index + 1).trim());
  }
  const names = {} as InstallerNames;
  for (const [field, key] of Object.entries(NAME_KEYS) as [
    keyof InstallerNames,
    string,
  ][]) {
    const value = values.get(key);
    if (!value) return null;
    names[field] = value;
  }
  return names;
}

export interface CheckRow {
  ok: boolean;
  pass: string;
  fail: string;
}

/**
 * Each name a tester's PC keeps apart from a production install: equal
 * names (Windows compares them without case) mean the test build would
 * overwrite, or its uninstaller delete, the real Collabute's.
 */
export function installerNameChecks(names: InstallerNames): CheckRow[] {
  const production = PRODUCTION_WINDOWS_NAMES;
  const differs = (a: string, b: string) =>
    a.trim().toLowerCase() !== b.trim().toLowerCase();
  return [
    {
      ok: differs(names.shortcutName, production.shortcutName),
      pass: `shortcut name "${names.shortcutName}" (Desktop and Start Menu), not "${production.shortcutName}"`,
      fail: `the shortcut name is "${names.shortcutName}", the same as production's: it would replace the real Collabute's Desktop and Start Menu shortcuts`,
    },
    {
      ok: differs(names.installFolder, production.installFolder),
      pass: `install folder "%LOCALAPPDATA%\\Programs\\${names.installFolder}", not "${production.installFolder}"`,
      fail: `the install folder is "${names.installFolder}", the same as production's`,
    },
    {
      ok: differs(names.appId, production.appId),
      pass: `app id "${names.appId}", not "${production.appId}"`,
      fail: `the app id is "${names.appId}", the same as production's`,
    },
    {
      ok: differs(names.appGuid, production.appGuid),
      pass: `uninstall entry {${names.appGuid}} ("${names.uninstallDisplayName}"), not production's {${production.appGuid}}`,
      fail: `the uninstall entry is {${names.appGuid}}, the same as production's: uninstalling one would remove the other`,
    },
    {
      ok: differs(names.productName, production.productName),
      pass: `product name "${names.productName}"`,
      fail: `the product name is "${names.productName}", the same as production's`,
    },
  ];
}

/** One file of the app, by its "/" path from the app's root. */
export interface AppFile {
  name: string;
  read: () => Buffer;
}

/**
 * The test build sends no analytics: no file of the app may hold a PostHog
 * key. The main and renderer bundles must be among the files, so a changed
 * layout can't make this pass by scanning nothing. Never prints the key.
 */
export function analyticsKeyChecks(where: string, files: AppFile[]): CheckRow[] {
  const names = files.map((file) => file.name);
  const mainEntry = MAIN_ENTRY.split(path.sep).join("/");
  const renderer = names.filter((name) =>
    /^app-build\/renderer\/.+\.js$/i.test(name)
  );
  const withKey = files
    .filter((file) => POSTHOG_KEY.test(file.read().toString("latin1")))
    .map((file) => file.name);
  return [
    {
      ok: names.includes(mainEntry),
      pass: `${where}: the main bundle (${mainEntry}) is scanned for a PostHog key`,
      fail: `${where}: the main bundle (${mainEntry}) isn't there to scan for a PostHog key`,
    },
    {
      ok: renderer.length > 0,
      pass: `${where}: ${renderer.length} renderer bundle(s) scanned for a PostHog key`,
      fail: `${where}: no renderer bundle (app-build/renderer/**/*.js) to scan for a PostHog key`,
    },
    {
      ok: withKey.length === 0,
      pass: `${where}: no PostHog key (phc_…) in any of its ${files.length} files: no analytics or session replay`,
      fail: `${where}: a PostHog key (phc_…) is built into ${withKey.join(", ")}: the app would send analytics and session recordings`,
    },
  ];
}

/** An OpenCode package (opencode-ai or a platform one) at any depth. */
const OPENCODE_PACKAGE = /(?:^|\/)node_modules\/(opencode(?:-[^/]+)?)(?:\/|$)/i;

/**
 * OpenCode is a dev tool for this repo; the app never runs it, and its
 * per-platform packages are ~170 MB each. None may ship, in app.asar or
 * beside it in app.asar.unpacked. `paths` are "/" paths inside `where`.
 */
export function opencodePackageChecks(
  where: string,
  paths: readonly string[]
): CheckRow {
  const found = new Set<string>();
  for (const entry of paths) {
    const match = OPENCODE_PACKAGE.exec(entry.replace(/\\/g, "/"));
    if (match) found.add(match[1]);
  }
  return {
    ok: found.size === 0,
    pass: `${where}: no OpenCode package (${paths.length} entries checked)`,
    fail: `${where}: ships OpenCode package(s) the app never runs: ${[...found].sort().join(", ")}`,
  };
}

/** Every path (files and folders) under `dir`, "/"-separated, relative. */
export function listTree(dir: string): string[] {
  const out: string[] = [];
  const walk = (current: string, prefix: string) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const name = prefix ? `${prefix}/${entry.name}` : entry.name;
      out.push(name);
      if (entry.isDirectory()) walk(path.join(current, entry.name), name);
    }
  };
  walk(dir, "");
  return out;
}

/** Every file in an app.asar (packed or unpacked), as AppFiles. */
export async function asarFiles(asarPath: string): Promise<AppFile[]> {
  const asar = (await import("@electron/asar")) as {
    extractFile: (archive: string, file: string) => Buffer;
    listPackage: (archive: string, options: object) => string[];
    statFile: (archive: string, file: string) => object;
  };
  const files: AppFile[] = [];
  for (const entry of asar.listPackage(asarPath, {})) {
    // Listed with a leading separator, in the platform's separators: the
    // same form extractFile and statFile look paths up in.
    const native = entry.replace(/^[\\/]/, "");
    const stat = asar.statFile(asarPath, native);
    if ("files" in stat || "link" in stat) continue;
    files.push({
      name: native.replace(/\\/g, "/"),
      read: () => asar.extractFile(asarPath, native),
    });
  }
  return files;
}

/** Every file under an app-build folder, named as it is inside app.asar. */
export function appBuildFiles(appBuild: string): AppFile[] {
  const files: AppFile[] = [];
  const walk = (dir: string, prefix: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const name = `${prefix}/${entry.name}`;
      if (entry.isDirectory()) walk(full, name);
      else if (entry.isFile())
        files.push({ name, read: () => readFileSync(full) });
    }
  };
  walk(appBuild, "app-build");
  return files;
}

const failures: string[] = [];
const passes: string[] = [];

function checkRow(row: CheckRow): void {
  check(row.ok, row.pass, row.fail);
}

function check(ok: unknown, pass: string, fail: string): void {
  if (ok) passes.push(pass);
  else failures.push(fail);
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Runs one step; an error becomes a FAIL row instead of a stack trace. */
function attempt(what: string, step: () => void): void {
  try {
    step();
  } catch (error) {
    failures.push(`couldn't ${what}: ${errorText(error)}`);
  }
}

function argValue(name: string): string | null {
  const index = process.argv.indexOf(name);
  return index >= 0 ? (process.argv[index + 1] ?? null) : null;
}

/** The main bundle's baked settings: gateway, release env and update feed. */
function checkMainBundle(source: string, where: string): void {
  check(
    source.includes(JSON.stringify(DEV_API)),
    `${where}: the gateway is ${DEV_API}`,
    `${where}: ${DEV_API} isn't baked in as the gateway`
  );
  check(
    !source.includes(PRODUCTION_API),
    `${where}: no ${PRODUCTION_API}`,
    `${where}: mentions ${PRODUCTION_API}`
  );
  check(
    /COLLABUTE_RELEASE_ENV:\s*"dev"/.test(source),
    `${where}: release environment "dev"`,
    `${where}: the release environment isn't "dev"`
  );
  // updater.ts never checks for updates when this is baked in as "1".
  check(
    /COLLABUTE_NO_UPDATE_FEED:\s*"1"\s*[,}]/.test(source),
    `${where}: built with COLLABUTE_NO_UPDATE_FEED=1 (the updater never checks)`,
    `${where}: COLLABUTE_NO_UPDATE_FEED=1 isn't baked in: the updater would try to check`
  );
  // updater.ts reads these at startup; empty or undefined means no feed.
  check(
    /COLLABUTE_UPDATE_URL:\s*(?:""|void 0|undefined)\s*[,}]/.test(source) &&
      /COLLABUTE_UPDATE_BASE_URL:\s*(?:""|void 0|undefined)\s*[,}]/.test(
        source
      ),
    `${where}: no update URL baked in`,
    `${where}: an update URL is baked in`
  );
  check(
    !RELEASE_FEED.test(source),
    `${where}: no release feed URL`,
    `${where}: contains a release feed URL`
  );
}

function sha256(file: string): string {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

async function checkRelease(releaseDir: string): Promise<void> {
  check(
    existsSync(releaseDir),
    `${releaseDir} exists`,
    `${releaseDir} is missing`
  );
  if (!existsSync(releaseDir)) return;
  const files = readdirSync(releaseDir).filter((name) =>
    statSync(path.join(releaseDir, name)).isFile()
  );

  const yml = files.filter((name) => /\.ya?ml$/i.test(name));
  // builder-debug.yml and builder-effective-config.yaml are build logs.
  const feeds = yml.filter((name) => !/^builder-/i.test(name));
  check(
    feeds.length === 0,
    "no latest.yml or other update manifest beside the installer",
    `update manifests beside the installer: ${feeds.join(", ")}`
  );
  const effective = path.join(releaseDir, "builder-effective-config.yaml");
  if (existsSync(effective)) {
    const config = readFileSync(effective, "utf8");
    check(
      /^publish:\s*null\s*$/m.test(config) || !/^publish:/m.test(config),
      "electron-builder's effective config has no publish target",
      "electron-builder's effective config has a publish target"
    );
  }

  const installers = files.filter((name) => /-Setup\.exe$/i.test(name));
  check(
    installers.length === 1,
    `one installer: ${installers.join(", ")}`,
    `expected one installer, found ${installers.length}: ${installers.join(", ")}`
  );
  const installer = installers[0];
  if (installer) {
    check(
      /-wintest\.\d+-Setup\.exe$/i.test(installer),
      `the installer's name says it is a test build (${installer})`,
      `the installer's name doesn't say it is a test build: ${installer}`
    );
    const sum = sha256(path.join(releaseDir, installer));
    writeFileSync(
      path.join(releaseDir, "SHA256SUMS.txt"),
      `${sum}  ${installer}\n`
    );
    passes.push(`sha256 ${sum}`);
  }

  const unpacked = path.join(releaseDir, "win-unpacked");
  const names = checkInstallerNames(releaseDir, unpacked);
  const resources = path.join(unpacked, "resources");
  check(
    existsSync(resources),
    "win-unpacked/resources exists",
    "win-unpacked/resources is missing"
  );
  check(
    !existsSync(path.join(resources, "app-update.yml")),
    "no app-update.yml in the packaged resources",
    "the packaged app has resources/app-update.yml (an update feed)"
  );
  const asarPath = path.join(resources, "app.asar");
  if (!existsSync(asarPath)) {
    failures.push(`${asarPath} is missing`);
    return;
  }
  const asar = (await import("@electron/asar")) as {
    extractFile: (archive: string, file: string) => Buffer;
    listPackage: (archive: string, options: object) => string[];
  };
  attempt("list app.asar", () => {
    const listed = asar
      .listPackage(asarPath, {})
      .map((entry) => entry.replace(/\\/g, "/").replace(/^\//, ""));
    check(
      !listed.some((entry) => /(^|\/)app-update\.yml$/i.test(entry)),
      "no app-update.yml inside app.asar",
      "app.asar contains an app-update.yml"
    );
    checkRow(opencodePackageChecks("app.asar", listed));
  });
  const unpackedAsar = path.join(resources, "app.asar.unpacked");
  attempt("list app.asar.unpacked", () => {
    checkRow(
      opencodePackageChecks(
        "app.asar.unpacked",
        existsSync(unpackedAsar) ? listTree(unpackedAsar) : []
      )
    );
  });
  try {
    for (const row of analyticsKeyChecks("app.asar", await asarFiles(asarPath)))
      checkRow(row);
  } catch (error) {
    failures.push(`couldn't scan app.asar for a PostHog key: ${errorText(error)}`);
  }
  attempt(`read app.asar/${MAIN_ENTRY}`, () => {
    const source = asar.extractFile(asarPath, MAIN_ENTRY).toString("utf8");
    checkMainBundle(source, `app.asar/${MAIN_ENTRY}`);
    // The id the running app registers with Windows (AppUserModelId:
    // taskbar, notifications) is baked in by Vite; it must be the
    // installer's.
    if (names) {
      check(
        source.includes(JSON.stringify(names.appId)),
        `app.asar/${MAIN_ENTRY}: runs as "${names.appId}", like its installer`,
        `app.asar/${MAIN_ENTRY}: "${names.appId}" (the installer's app id) isn't baked in`
      );
    }
  });
  attempt("read app.asar/package.json", () => {
    // Only the version: package.json's productName is the source's
    // ("Collabute") whatever the build is called.
    const pkg = JSON.parse(
      asar.extractFile(asarPath, "package.json").toString("utf8")
    ) as { version?: string };
    check(
      TEST_VERSION.test(pkg.version ?? ""),
      `the app's version says it is a test build (${pkg.version})`,
      `the app's version doesn't say it is a test build: ${pkg.version}`
    );
  });
}

/**
 * The names the installer was built with (shortcut, install folder, app id,
 * uninstall entry), and the app's exe in win-unpacked. Returns them when
 * they could be read.
 */
function checkInstallerNames(
  releaseDir: string,
  unpacked: string
): InstallerNames | null {
  const file = path.join(releaseDir, INSTALLER_NAMES_FILE);
  if (!existsSync(file)) {
    failures.push(
      `${INSTALLER_NAMES_FILE} is missing: the installer didn't record its names (scripts/windows-test-build-names.nsh)`
    );
    return null;
  }
  const names = parseInstallerNames(readFileSync(file, "utf8"));
  if (!names) {
    failures.push(`${INSTALLER_NAMES_FILE} is incomplete`);
    return null;
  }
  for (const row of installerNameChecks(names)) checkRow(row);
  const exe = `${names.productFilename}.exe`;
  check(
    existsSync(path.join(unpacked, exe)),
    `the packaged app is win-unpacked/${exe}`,
    `win-unpacked/${exe} (the installer's app) is missing`
  );
  return names;
}

async function main(): Promise<void> {
  const appBuild = argValue("--app-build");
  const release = argValue("--release");
  if (!appBuild && !release) {
    console.error(
      "Usage: verify-windows-test-build.ts --app-build <dir> | --release <dir>"
    );
    process.exit(2);
  }
  if (appBuild) {
    const entry = path.join(appBuild, "build", "index.js");
    if (existsSync(entry)) {
      attempt(`read ${entry}`, () =>
        checkMainBundle(readFileSync(entry, "utf8"), entry)
      );
    } else {
      failures.push(`${entry} is missing`);
    }
    attempt(`scan ${appBuild} for a PostHog key`, () => {
      for (const row of analyticsKeyChecks(appBuild, appBuildFiles(appBuild)))
        checkRow(row);
    });
  }
  if (release) {
    try {
      await checkRelease(release);
    } catch (error) {
      failures.push(`couldn't check ${release}: ${errorText(error)}`);
    }
  }

  for (const line of passes) console.log(`PASS  ${line}`);
  for (const line of failures) console.error(`FAIL  ${line}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const rows = [
      ...passes.map((line) => `| PASS | ${line} |`),
      ...failures.map((line) => `| FAIL | ${line} |`),
    ];
    writeFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `### Windows test build checks\n\n| | |\n|---|---|\n${rows.join("\n")}\n\n`,
      { flag: "a" }
    );
  }
  process.exit(failures.length ? 1 : 0);
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(`FAIL  the check itself crashed: ${errorText(error)}`);
    process.exit(1);
  });
}
