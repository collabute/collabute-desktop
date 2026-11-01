import { describe, expect, it } from "bun:test";
import { parseLsappinfoBundleId, styleForApp } from "./dictation-style";

describe("styleForApp", () => {
  it("reads code editors and terminals as code", () => {
    expect(styleForApp({ bundleId: "com.microsoft.VSCode" })).toBe("code");
    expect(styleForApp({ bundleId: "com.jetbrains.intellij" })).toBe("code");
    expect(styleForApp({ bundleId: "com.googlecode.iterm2" })).toBe("code");
    expect(styleForApp({ app: "Cursor" })).toBe("code");
    expect(styleForApp({ app: "Terminal" })).toBe("code");
  });

  it("reads chat apps as casual", () => {
    expect(styleForApp({ bundleId: "com.tinyspeck.slackmacgap" })).toBe(
      "casual"
    );
    expect(styleForApp({ bundleId: "com.apple.MobileSMS" })).toBe("casual");
    expect(styleForApp({ app: "WhatsApp" })).toBe("casual");
    expect(styleForApp({ app: "Discord" })).toBe("casual");
  });

  it("reads mail and documents as formal", () => {
    expect(styleForApp({ bundleId: "com.apple.mail" })).toBe("formal");
    expect(styleForApp({ bundleId: "com.apple.Notes" })).toBe("formal");
    expect(styleForApp({ app: "Microsoft Word" })).toBe("formal");
    expect(styleForApp({ app: "Google Docs" })).toBe("formal");
  });

  it("falls back to default", () => {
    expect(styleForApp({})).toBe("default");
    expect(styleForApp({ app: "Safari", bundleId: "com.apple.Safari" })).toBe(
      "default"
    );
  });

  it("prefers the bundle id over the name", () => {
    expect(styleForApp({ app: "Mail", bundleId: "com.microsoft.VSCode" })).toBe(
      "code"
    );
  });
});

describe("parseLsappinfoBundleId", () => {
  it("reads both lsappinfo formats", () => {
    expect(
      parseLsappinfoBundleId(
        '"Mail" ASN:0x0-0x34034:\n    bundleID="com.apple.mail"\n'
      )
    ).toBe("com.apple.mail");
    expect(
      parseLsappinfoBundleId('"CFBundleIdentifier"="com.apple.Terminal"')
    ).toBe("com.apple.Terminal");
    expect(parseLsappinfoBundleId('bundleID="[ NULL ]"')).toBeUndefined();
    expect(parseLsappinfoBundleId("")).toBeUndefined();
  });
});
