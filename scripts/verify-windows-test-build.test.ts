import { afterAll, describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createPackage } from "@electron/asar";
import { UUID } from "builder-util-runtime";
import {
  analyticsKeyChecks,
  appBuildFiles,
  asarFiles,
  installerNameChecks,
  listTree,
  opencodePackageChecks,
  parseInstallerNames,
  PRODUCTION_WINDOWS_NAMES,
  type InstallerNames,
} from "./verify-windows-test-build";

const TEST_BUILD: InstallerNames = {
  productName: "Collabute Dev",
  productFilename: "Collabute Dev",
  installFolder: "Collabute Dev",
  shortcutName: "Collabute Dev",
  appId: "com.collabute.desktop.dev",
  appGuid: "703f61f8-feaf-5945-8331-d56d835674df",
  uninstallDisplayName: "Collabute Dev 1.2.3-wintest.4",
};

const NAMES_FILE = [
  "PRODUCT_NAME=Collabute Dev",
  "PRODUCT_FILENAME=Collabute Dev",
  "APP_FILENAME=Collabute Dev",
  "SHORTCUT_NAME=Collabute Dev",
  "APP_ID=com.collabute.desktop.dev",
  "APP_GUID=703f61f8-feaf-5945-8331-d56d835674df",
  "UNINSTALL_DISPLAY_NAME=Collabute Dev 1.2.3-wintest.4",
  "",
].join("\r\n");

describe("parseInstallerNames", () => {
  it("reads what the NSIS include writes", () => {
    expect(parseInstallerNames(NAMES_FILE)).toEqual(TEST_BUILD);
  });

  it("refuses a file with a name missing or empty", () => {
    expect(parseInstallerNames(NAMES_FILE.replace(/^SHORTCUT_NAME=.*$/m, ""))).toBeNull();
    expect(
      parseInstallerNames(NAMES_FILE.replace(/^APP_ID=.*$/m, "APP_ID="))
    ).toBeNull();
  });

  it("writes every key it reads", () => {
    const nsh = readFileSync(
      path.join(import.meta.dir, "windows-test-build-names.nsh"),
      "utf8"
    );
    for (const line of NAMES_FILE.split("\r\n").filter(Boolean)) {
      const key = line.slice(0, line.indexOf("="));
      expect(nsh).toContain(`"${key}=\${${key}}$\\n"`);
    }
  });
});

describe("installerNameChecks", () => {
  it("passes a test build whose names all differ from production", () => {
    const rows = installerNameChecks(TEST_BUILD);
    expect(rows.every((row) => row.ok)).toBe(true);
  });

  it.each([
    ["shortcutName", "Collabute"],
    ["installFolder", "collabute"],
    ["appId", "com.collabute.desktop"],
    ["appGuid", PRODUCTION_WINDOWS_NAMES.appGuid.toUpperCase()],
    ["productName", "Collabute"],
  ] as const)("fails when %s is production's (%s)", (field, value) => {
    const rows = installerNameChecks({ ...TEST_BUILD, [field]: value });
    expect(rows.filter((row) => !row.ok)).toHaveLength(1);
  });

  it("knows production's uninstall entry the way electron-builder derives it", () => {
    // NsisTarget: UUID.v5(appId, UUID.parse(ELECTRON_BUILDER_NS_UUID)).
    const namespace = UUID.parse("50e065bc-3134-11e6-9bab-38c9862bdaf3");
    expect(UUID.v5(PRODUCTION_WINDOWS_NAMES.appId, namespace)).toBe(
      PRODUCTION_WINDOWS_NAMES.appGuid
    );
    expect(UUID.v5(TEST_BUILD.appId, namespace)).toBe(TEST_BUILD.appGuid);
  });
});

describe("the PostHog key check", () => {
  const tempDir = mkdtempSync(path.join(tmpdir(), "verify-windows-test-build-"));
  afterAll(() => rmSync(tempDir, { recursive: true, force: true }));
  // Looks like a key to the check; isn't one.
  const FAKE_KEY = "phc_NotARealKey0000000000000000000000000000000";
  // What the check needs to find in a DEV test build's main bundle.
  const MAIN_SOURCE = [
    'const env = { COLLABUTE_API_URL: "https://api-dev.collabute.ai",',
    'COLLABUTE_RELEASE_ENV: "dev", COLLABUTE_UPDATE_URL: "",',
    'COLLABUTE_UPDATE_BASE_URL: "", COLLABUTE_NO_UPDATE_FEED: "1" };',
    'const posthog = { key: "" };',
  ].join("\n");
  const RENDERER_SOURCE = 'const apiKey = "";';
  let appCount = 0;

  /** An app folder holding app-build/ (main, preload, renderer), like app.asar's. */
  function writeApp(edit: { main?: string; renderer?: string; preload?: string } = {}): string {
    appCount += 1;
    const root = path.join(tempDir, `app-${appCount}`);
    const files: Record<string, string> = {
      "app-build/build/index.js": edit.main ?? MAIN_SOURCE,
      "app-build/build/preload.js": edit.preload ?? "",
      "app-build/renderer/main_window/assets/index-abc123.js":
        edit.renderer ?? RENDERER_SOURCE,
      "app-build/renderer/main_window/index.html": "<html></html>",
      "package.json": '{"version":"1.2.3-wintest.4"}',
    };
    for (const [name, text] of Object.entries(files)) {
      const file = path.join(root, ...name.split("/"));
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, text);
    }
    return root;
  }

  async function packApp(root: string): Promise<string> {
    const asarPath = `${root}.asar`;
    await createPackage(root, asarPath);
    return asarPath;
  }

  const failed = (rows: { ok: boolean; fail: string }[]) =>
    rows.filter((row) => !row.ok).map((row) => row.fail);

  it("passes an app.asar with no key, having scanned its main and renderer bundles", async () => {
    const rows = analyticsKeyChecks("app.asar", await asarFiles(await packApp(writeApp())));
    expect(failed(rows)).toEqual([]);
    expect(rows.map((row) => row.ok)).toEqual([true, true, true]);
  });

  it.each(["main", "renderer", "preload"] as const)(
    "fails an app.asar whose %s bundle holds a PostHog key, without printing it",
    async (bundle) => {
      const source = `${bundle === "main" ? MAIN_SOURCE : ""}\nposthog.init("${FAKE_KEY}");`;
      const asarPath = await packApp(writeApp({ [bundle]: source }));
      const failures = failed(analyticsKeyChecks("app.asar", await asarFiles(asarPath)));
      expect(failures).toHaveLength(1);
      expect(failures[0]).toContain("PostHog key");
      expect(failures[0]).not.toContain(FAKE_KEY);
    }
  );

  it("fails when there is no renderer bundle to scan", () => {
    const root = writeApp();
    rmSync(path.join(root, "app-build", "renderer"), { recursive: true });
    const failures = failed(
      analyticsKeyChecks("app-build", appBuildFiles(path.join(root, "app-build")))
    );
    expect(failures).toEqual([
      "app-build: no renderer bundle (app-build/renderer/**/*.js) to scan for a PostHog key",
    ]);
  });

  async function runScript(appBuild: string) {
    const child = Bun.spawn(
      [
        process.execPath,
        path.join(import.meta.dir, "verify-windows-test-build.ts"),
        "--app-build",
        appBuild,
      ],
      { stdout: "pipe", stderr: "pipe", env: { ...process.env, GITHUB_STEP_SUMMARY: "" } }
    );
    const [stdout, stderr, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    return { output: stdout + stderr, code };
  }

  it("the script fails a main bundle built without COLLABUTE_NO_UPDATE_FEED=1", async () => {
    const result = await runScript(
      path.join(
        writeApp({ main: MAIN_SOURCE.replace('COLLABUTE_NO_UPDATE_FEED: "1"', "COLLABUTE_NO_UPDATE_FEED: void 0") }),
        "app-build"
      )
    );
    expect(result.output).toContain("COLLABUTE_NO_UPDATE_FEED=1 isn't baked in");
    expect(result.code).toBe(1);
  });

  it("the script passes a clean app-build and fails one with a key in a renderer bundle", async () => {
    const clean = await runScript(path.join(writeApp(), "app-build"));
    expect(clean.output).toContain("no PostHog key");
    expect(clean.code).toBe(0);

    const withKey = await runScript(
      path.join(writeApp({ renderer: `posthog.init("${FAKE_KEY}")` }), "app-build")
    );
    expect(withKey.code).toBe(1);
    expect(withKey.output).toMatch(/^FAIL {2}.*app-build: a PostHog key/m);
    expect(withKey.output).toContain("a PostHog key (phc_…) is built into");
    expect(withKey.output).not.toContain(FAKE_KEY);
  });
});

describe("opencodePackageChecks", () => {
  it("passes a build without OpenCode, and lists what it checked", () => {
    const row = opencodePackageChecks("app.asar", [
      "node_modules/koffi/index.js",
      "node_modules/@ban-dal/os-bridge/index.node",
      "app-build/build/index.js",
      "node_modules/opencodex/readme.txt",
    ]);
    expect(row.ok).toBe(true);
    expect(row.pass).toContain("4 entries");
  });

  it("fails on opencode-ai or any platform package, at any depth, with either separator", () => {
    const row = opencodePackageChecks("app.asar.unpacked", [
      "node_modules/opencode-windows-x64/bin/opencode.exe",
      "node_modules\\opencode-windows-x64-baseline\\bin\\opencode.exe",
      "node_modules/some-dep/node_modules/opencode-ai/package.json",
      "node_modules/opencode-windows-x64",
    ]);
    expect(row.ok).toBe(false);
    expect(row.fail).toContain(
      "opencode-ai, opencode-windows-x64, opencode-windows-x64-baseline"
    );
  });

  it("finds a package in a real unpacked folder", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "unpacked-"));
    try {
      mkdirSync(path.join(dir, "node_modules", "opencode-windows-x64", "bin"), {
        recursive: true,
      });
      writeFileSync(
        path.join(dir, "node_modules", "opencode-windows-x64", "bin", "opencode.exe"),
        ""
      );
      const tree = listTree(dir);
      expect(tree).toContain("node_modules/opencode-windows-x64/bin/opencode.exe");
      expect(opencodePackageChecks("app.asar.unpacked", tree).ok).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("matches what electron-builder.config.cjs leaves out", () => {
    const config = readFileSync(
      path.join(import.meta.dir, "..", "electron-builder.config.cjs"),
      "utf8"
    );
    expect(config).toContain('"!node_modules/opencode-ai/**"');
    expect(config).toContain('"!node_modules/opencode-*/**"');
  });
});
