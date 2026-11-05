import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { UUID } from "builder-util-runtime";
import {
  installerNameChecks,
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
