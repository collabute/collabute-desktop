import type { ForgeConfig } from "@electron-forge/shared-types";
import { MakerSquirrel } from "@electron-forge/maker-squirrel";
import { MakerDMG } from "@electron-forge/maker-dmg";
import { MakerZIP } from "@electron-forge/maker-zip";
import { MakerDeb } from "@electron-forge/maker-deb";
import { MakerRpm } from "@electron-forge/maker-rpm";
import { VitePlugin } from "@electron-forge/plugin-vite";
import { FusesPlugin } from "@electron-forge/plugin-fuses";
import { FuseV1Options, FuseVersion } from "@electron/fuses";

const appleTeamId = process.env.APPLE_TEAM_ID ?? "T5BZXCGCW8";
const signIdentity = process.env.SIGN_IDENTITY;

// Only enable notarization when Apple credentials are available
const hasAppleCredentials = !!(
  process.env.APPLE_ID &&
  process.env.APPLE_PASSWORD &&
  appleTeamId
);

// Signing requires explicit identity when credentials are present.
// Get it from: security find-identity -p codesigning -v
// Must be "Developer ID Application: Your Company (TEAM_ID)", not Apple Development/Distribution
const canSignAndNotarize = hasAppleCredentials && signIdentity;

const config: ForgeConfig = {
  packagerConfig: {
    asar: true,
    name: "Collabute",
    executableName: "collabute",
    appBundleId: "com.collabute.desktop",
    appCategoryType: "public.app-category.productivity",
    icon: "./assets/icons/app-icon",
    // Only sign when Apple credentials AND signing identity are available.
    // Without identity, @electron/osx-sign falls back to ad-hoc (invalid for notarization).
    osxSign: canSignAndNotarize
      ? {
          identity: signIdentity!,
          optionsForFile: () => ({
            entitlements: "./entitlements.mac.plist",
          }),
        }
      : undefined,
    osxNotarize: canSignAndNotarize
      ? {
          appleId: process.env.APPLE_ID!,
          appleIdPassword: process.env.APPLE_PASSWORD!,
          teamId: appleTeamId,
        }
      : undefined,
    extraResource: [
      "./assets",
      "./native/CollabuteAudio/.build/release/collabute-audio",
      "./app-update.yml",
    ],
    protocols: [
      {
        name: "Collabute",
        schemes: ["collabute"],
      },
    ],
    extendInfo: {
      NSMicrophoneUsageDescription:
        "Collabute needs microphone access to record your voice during meetings.",
      NSScreenCaptureUsageDescription:
        "Collabute needs screen recording permission to capture meeting audio from your system.",
      NSCalendarsUsageDescription:
        "Collabute needs calendar access to detect and sync your upcoming meetings.",
      LSUIElement: false,
    },
  },
  rebuildConfig: {},
  makers: [
    new MakerSquirrel({
      name: "Collabute",
      setupIcon: "./assets/icons/app-icon.ico",
    }),
    new MakerDMG({}, ["darwin"]),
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
      // enable only when properly signed to avoid runtime crashes
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]:
        canSignAndNotarize,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    }),
  ],
};

export default config;
