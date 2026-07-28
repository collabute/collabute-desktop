import { describe, expect, test } from "bun:test";
import path from "node:path";
import { getPackagedOsBridgeModulePath } from "./load-os-bridge";

describe("getPackagedOsBridgeModulePath", () => {
  test("resolves the arm64 native package copied into a macOS app", () => {
    expect(
      getPackagedOsBridgeModulePath(
        "/Applications/Collabute.app/Contents/Resources",
        "darwin",
        "arm64"
      )
    ).toBe(
      path.join(
        "/Applications/Collabute.app/Contents/Resources",
        "os-bridge-darwin-arm64"
      )
    );
  });

  test("resolves the x64 native package copied into a macOS app", () => {
    expect(
      getPackagedOsBridgeModulePath(
        "/tmp/Collabute.app/Contents/Resources",
        "darwin",
        "x64"
      )
    ).toBe(
      path.join("/tmp/Collabute.app/Contents/Resources", "os-bridge-darwin-x64")
    );
  });

  test("does not invent a fallback package for unsupported targets", () => {
    expect(
      getPackagedOsBridgeModulePath("/tmp/resources", "linux", "x64")
    ).toBeNull();
    expect(
      getPackagedOsBridgeModulePath("/tmp/resources", "darwin", "ia32")
    ).toBeNull();
  });
});
