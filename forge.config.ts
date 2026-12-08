import type { ForgeConfig } from "@electron-forge/shared-types";
import { MakerDMG } from "@electron-forge/maker-dmg";
import { MakerZIP } from "@electron-forge/maker-zip";
import { MakerDeb } from "@electron-forge/maker-deb";
import { MakerRpm } from "@electron-forge/maker-rpm";
import { AutoUnpackNativesPlugin } from "@electron-forge/plugin-auto-unpack-natives";
import { VitePlugin } from "@electron-forge/plugin-vite";
import { FusesPlugin } from "@electron-forge/plugin-fuses";
import { FuseV1Options, FuseVersion } from "@electron/fuses";
import fs from "node:fs";
import path from "node:path";

const appleTeamId = process.env.APPLE_TEAM_ID ?? "T5BZXCGCW8";
const productName = process.env.COLLABUTE_PRODUCT_NAME ?? "Collabute";
const appBundleId =
  process.env.COLLABUTE_APP_BUNDLE_ID ?? "com.collabute.desktop";
const protocolScheme = process.env.COLLABUTE_PROTOCOL_SCHEME ?? "collabute";
const protocolLabel =
  protocolScheme === "collabute" ? "Collabute" : productName;

// Only enable signing/notarization when Apple credentials and a macOS cert are available.
const hasMacSigningCertificate = Boolean(
  process.env.MAC_CSC_LINK &&
    (process.env.MAC_CSC_KEY_PASSWORD || process.env.MAC_CSC_PASSWORD)
);
const hasAppleCredentials = !!(
  process.env.APPLE_ID &&
  process.env.APPLE_PASSWORD &&
  appleTeamId &&
  hasMacSigningCertificate
);

const extraResources = ["./assets"];

if (process.platform === "darwin") {
  // Liquid Glass app icon for macOS 26+ (scripts/brand/build-app-icon.sh);
  // older macOS keeps app-icon.icns.
  extraResources.push("./assets/icons/mac/Assets.car");
  extraResources.push("./resources/bin/collabute-audio");
  extraResources.push("./resources/bin/collabute-notch");
  extraResources.push("./resources/bin/collabute-speakers");
  extraResources.push("./resources/helpers/CollabuteSpeechHelper.app");
  extraResources.push("./node_modules/koffi");
  extraResources.push(
    `./node_modules/@koromix/koffi-darwin-${process.arch}/darwin_${process.arch}`
  );
  // Vite cannot bundle native Node addons and Forge's packaged app contains no
  // node_modules. Copy the current architecture's bridge beside app.asar so the
  // main-process loader can read the real macOS notification status.
  extraResources.push(
    `./node_modules/@ban-dal/os-bridge-darwin-${process.arch}`
  );
}

const config: ForgeConfig = {
  packagerConfig: {
    asar: true,
    name: productName,
    // Packager writes CFBundleDisplayName from executableName after applying
    // extendInfo, so on macOS it must be the product name or the Dock shows
    // "collabute". Linux packages keep the lowercase binary name.
    executableName: process.platform === "darwin" ? productName : "collabute",
    appBundleId,
    appCategoryType: "public.app-category.productivity",
    icon: "./assets/icons/app-icon",
    // Sign when Apple credentials are available. @electron/osx-sign auto-discovers
    // Developer ID Application from keychain (no SIGN_IDENTITY needed).
    osxSign: hasAppleCredentials
      ? {
          optionsForFile: () => ({
            entitlements: "./entitlements.mac.plist",
          }),
        }
      : undefined,
    osxNotarize: hasAppleCredentials
      ? {
          appleId: process.env.APPLE_ID!,
          appleIdPassword: process.env.APPLE_PASSWORD!,
          teamId: appleTeamId,
        }
      : undefined,
    extraResource: extraResources,
    protocols: [
      {
        name: protocolLabel,
        schemes: [protocolScheme],
      },
    ],
    extendInfo: {
      CFBundleName: productName,
      CFBundleDisplayName: productName,
      CFBundleIconName: "AppIcon",
      NSMicrophoneUsageDescription:
        "Collabute needs microphone access to record meetings and to turn your speech into text.",
      NSSpeechRecognitionUsageDescription:
        "Collabute needs speech recognition access to convert your voice into text locally on your Mac.",
      NSScreenCaptureUsageDescription:
        "Collabute needs screen recording permission to capture meeting audio from your system.",
      NSCalendarsUsageDescription:
        "Collabute needs calendar access to detect and sync your upcoming meetings.",
      NSAppleEventsUsageDescription:
        "Flow uses AppleScript to do what you ask in your other apps.",
      LSUIElement: false,
    },
    // extraResource copies by basename, so Koffi's binary lands at
    // Resources/darwin_<arch>. Koffi only looks in Resources/koffi/darwin_<arch>,
    // and the installed bundle is signed and root-owned, so move it before
    // signing instead of copying it at runtime.
    afterCopyExtraResources: [
      (buildPath, _electronVersion, platform, arch, callback) => {
        if (platform !== "darwin") return callback();
        try {
          const appDir = fs
            .readdirSync(buildPath)
            .find((name) => name.endsWith(".app"));
          if (!appDir) throw new Error(`No .app bundle in ${buildPath}`);
          const resources = path.join(buildPath, appDir, "Contents", "Resources");
          fs.renameSync(
            path.join(resources, `darwin_${arch}`),
            path.join(resources, "koffi", `darwin_${arch}`)
          );
          callback();
        } catch (error) {
          callback(error as Error);
        }
      },
    ],
  },
  rebuildConfig: {},
  makers: [
    new MakerDMG(
      {
        icon: "./assets/icons/app-icon.icns",
        background: "./assets/dmg/dmg-background.tiff",
        iconSize: 96,
        additionalDMGOptions: {
          window: { size: { width: 600, height: 420 } },
        },
        contents: (opts) => [
          { x: 150, y: 205, type: "file", path: opts.appPath },
          { x: 450, y: 205, type: "link", path: "/Applications" },
        ],
      },
      ["darwin"]
    ),
    new MakerZIP({}, ["darwin"]),
    new MakerRpm({
      options: {
        icon: "./assets/icons/app-icon.png",
      },
    }),
    new MakerDeb({
      options: {
        icon: "./assets/icons/app-icon.png",
        maintainer: "Collabute",
        homepage: "https://collabute.com",
      },
    }),
  ],
  plugins: [
    new AutoUnpackNativesPlugin({}),
    new VitePlugin({
      build: [
        {
          entry: "src/main/index.ts",
          config: "vite.main.config.ts",
          target: "main",
        },
        {
          entry: "src/preload/index.ts",
          config: "vite.preload.config.ts",
          target: "preload",
        },
      ],
      renderer: [
        {
          name: "main_window",
          config: "vite.renderer.config.ts",
        },
      ],
    }),
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      // ASAR integrity validation requires a proper Apple Developer certificate;
      // enable only when credentials are available to avoid runtime crashes
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]:
        hasAppleCredentials,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    }),
  ],
};

export default config;
