#!/usr/bin/env bun
/**
 * Checks a private Windows test build (.github/workflows/windows-test-build.yml)
 * before it is handed to a tester:
 *
 * - its main bundle talks to DEV (api-dev.collabute.ai), never production;
 * - it has no update feed: nothing baked in, no app-update.yml in its
 *   resources and no latest.yml beside the installer, so it can never update
 *   itself to a release;
 * - its installer and version say it is a test build.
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

const failures: string[] = [];
const passes: string[] = [];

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
  });
  attempt(`read app.asar/${MAIN_ENTRY}`, () => {
    checkMainBundle(
      asar.extractFile(asarPath, MAIN_ENTRY).toString("utf8"),
      `app.asar/${MAIN_ENTRY}`
    );
  });
  attempt("read app.asar/package.json", () => {
    const pkg = JSON.parse(
      asar.extractFile(asarPath, "package.json").toString("utf8")
    ) as { version?: string; productName?: string; name?: string };
    check(
      TEST_VERSION.test(pkg.version ?? ""),
      `the app's version says it is a test build (${pkg.version})`,
      `the app's version doesn't say it is a test build: ${pkg.version}`
    );
    passes.push(`product name: ${pkg.productName ?? pkg.name ?? "?"}`);
  });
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

main().catch((error: unknown) => {
  console.error(`FAIL  the check itself crashed: ${errorText(error)}`);
  process.exit(1);
});
