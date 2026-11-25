/* eslint-disable @typescript-eslint/no-var-requires -- a CommonJS config loads modules with require() */
const path = require("node:path");

function normalizeBaseUrl(value) {
  if (!value || typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.replace(/\/latest(?:-mac)?\.yml$/i, "").replace(/\/+$/, "");
}

function resolvePublishUrl() {
  const baseUrl = normalizeBaseUrl(process.env.COLLABUTE_UPDATE_BASE_URL);
  if (baseUrl) {
    const releaseEnv = process.env.COLLABUTE_RELEASE_ENV || "production";
    return `${baseUrl}/${releaseEnv}`;
  }

  return normalizeBaseUrl(process.env.COLLABUTE_UPDATE_URL);
}

const publishUrl = resolvePublishUrl();
/**
 * A private test build (.github/workflows/windows-test-build.yml) has no
 * update feed at all: publish is null, so electron-builder writes no
 * latest.yml and no resources/app-update.yml, and doesn't fall back to a
 * provider it detects from the git remote. Release builds never set this.
 */
const noUpdateFeed = process.env.COLLABUTE_NO_UPDATE_FEED === "1";
const productName = process.env.COLLABUTE_PRODUCT_NAME || "Collabute";
/**
 * The test build's installer writes the names it really installs under
 * (shortcut, install folder, app id) to out/release, for
 * scripts/verify-windows-test-build.ts. Release builds don't include it.
 */
const windowsTestBuildInclude = noUpdateFeed
  ? "scripts/windows-test-build-names.nsh"
  : undefined;
const appId = process.env.COLLABUTE_APP_BUNDLE_ID || "com.collabute.desktop";
const protocolScheme = process.env.COLLABUTE_PROTOCOL_SCHEME || "collabute";
const protocolLabel =
  protocolScheme === "collabute" ? "Collabute" : productName;

function resolveAzureArtifactSigningConfig() {
  const endpoint = process.env.AZURE_ARTIFACT_SIGNING_ENDPOINT?.trim();
  const codeSigningAccountName =
    process.env.AZURE_ARTIFACT_SIGNING_ACCOUNT_NAME?.trim();
  const certificateProfileName =
    process.env.AZURE_ARTIFACT_SIGNING_CERT_PROFILE_NAME?.trim();

  if (!endpoint || !codeSigningAccountName || !certificateProfileName) {
    return null;
  }

  return {
    endpoint,
    codeSigningAccountName,
    certificateProfileName,
    publisherName:
      process.env.AZURE_ARTIFACT_SIGNING_PUBLISHER_NAME?.trim() || "Collabute",
  };
}

const azureArtifactSigning = resolveAzureArtifactSigningConfig();

/**
 * Koffi 3 ships its native module in per-platform packages. Windows copies the
 * one for the build's arch to Resources/koffi/win32_<arch>, where Koffi looks.
 * electron-builder only warns about a missing extraResources source, so fail
 * the Windows build instead of shipping an app whose dictation can't load.
 */
function assertWindowsKoffiBinary(context) {
  if (context.electronPlatformName !== "win32") return;
  const { existsSync } = require("node:fs");
  const { Arch } = require("electron-builder");
  const arch = Arch[context.arch];
  const binary = path.join(
    __dirname,
    "node_modules",
    "@koromix",
    `koffi-win32-${arch}`,
    `win32_${arch}`,
    "koffi.node"
  );
  if (!existsSync(binary)) {
    throw new Error(
      `Koffi's Windows ${arch} binary is missing (${binary}). Run bun install on a Windows ${arch} machine.`
    );
  }
}

/** @type {import('electron-builder').Configuration} */
module.exports = {
  appId,
  productName,
  asar: true,
  npmRebuild: false,
  asarUnpack: ["node_modules/@ban-dal/**"],
  beforePack: assertWindowsKoffiBinary,
  directories: {
    output: "out/release",
  },
  files: [
    "app-build/**/*",
    "**/*",
    "!.agents{,/**/*}",
    "!.claude{,/**/*}",
    "!.context{,/**/*}",
    "!.cursor{,/**/*}",
    "!docs{,/**/*}",
    "!native{,/**/*}",
    "!out{,/**/*}",
    "!resources/bin{,/**/*}",
    "!scripts{,/**/*}",
    "!node_modules/@anthropic-ai/**",
    // OpenCode is a dev tool for this repo (opencode.json); the app never
    // runs it. Its per-platform packages hold ~170 MB binaries each.
    "!node_modules/opencode-ai/**",
    "!node_modules/opencode-*/**",
    "!src{,/**/*}",
    "!test-results{,/**/*}",
    "!**/*.md",
    "!**/*.map",
    "!app-update.yml",
    "!build-with-env.sh",
  ],
  extraMetadata: {
    main: "app-build/build/index.js",
  },
  protocols: [
    {
      name: protocolLabel,
      schemes: [protocolScheme],
    },
  ],
  publish: noUpdateFeed
    ? null
    : publishUrl
      ? [
          {
            provider: "generic",
            url: publishUrl,
          },
        ]
      : undefined,
  mac: {
    category: "public.app-category.productivity",
    icon: "assets/icons/app-icon.icns",
    artifactName: "Collabute-macOS-${arch}-${version}.${ext}",
    target: ["dmg", "zip"],
    hardenedRuntime: true,
    entitlements: "entitlements.mac.plist",
    entitlementsInherit: "entitlements.mac.plist",
    gatekeeperAssess: false,
    extendInfo: {
      CFBundleName: productName,
      CFBundleDisplayName: productName,
      CFBundleIconName: "AppIcon",
      NSMicrophoneUsageDescription:
        "Collabute needs microphone access to record meetings and to turn your speech into text.",
      NSScreenCaptureUsageDescription:
        "Collabute needs screen recording permission to capture meeting audio from your system.",
      NSCalendarsUsageDescription:
        "Collabute needs calendar access to detect and sync your upcoming meetings.",
      LSUIElement: false,
    },
    extraResources: [
      // Liquid Glass app icon for macOS 26+ (scripts/brand/build-app-icon.sh).
      { from: "assets/icons/mac/Assets.car", to: "Assets.car" },
      {
        from: path.join("resources", "bin", "collabute-audio"),
        to: path.join("bin", "collabute-audio"),
      },
      {
        from: path.join("resources", "bin", "collabute-notch"),
        to: path.join("bin", "collabute-notch"),
      },
      {
        from: path.join("resources", "bin", "collabute-speakers"),
        to: path.join("bin", "collabute-speakers"),
      },
      {
        from: "node_modules/koffi",
        to: "koffi",
      },
      {
        from: `node_modules/@koromix/koffi-darwin-${process.arch}/darwin_${process.arch}`,
        to: `koffi/darwin_${process.arch}`,
      },
    ],
  },
  dmg: {
    icon: "assets/icons/app-icon.icns",
    title: "Collabute",
    background: "assets/dmg/dmg-background.png",
    window: { width: 600, height: 420 },
    iconSize: 96,
    contents: [
      { x: 150, y: 205, type: "file" },
      { x: 450, y: 205, type: "link", path: "/Applications" },
    ],
  },
  win: {
    icon: "assets/icons/app-icon.ico",
    artifactName: "Collabute-windows-${arch}-${version}.${ext}",
    target: ["nsis"],
    extraResources: [
      {
        from: "node_modules/koffi",
        to: "koffi",
      },
      {
        // ${arch} is the build's arch (x64 or arm64), not the host's.
        from: "node_modules/@koromix/koffi-win32-${arch}/win32_${arch}",
        to: "koffi/win32_${arch}",
      },
    ],
    ...(azureArtifactSigning
      ? {
          signtoolOptions: {
            publisherName: azureArtifactSigning.publisherName,
            signingHashAlgorithms: ["sha256"],
            sign: path.join(__dirname, "scripts", "windows-azure-trusted-sign.cjs"),
          },
        }
      : {}),
  },
  nsis: {
    artifactName: "Collabute-windows-${arch}-${version}-Setup.${ext}",
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: false,
    createDesktopShortcut: "always",
    // Desktop and Start Menu shortcut: "Collabute" for a release, "Collabute
    // Dev" for a test build, so one never overwrites (or uninstalls) the
    // other's shortcuts.
    shortcutName: productName,
    deleteAppDataOnUninstall: false,
    ...(windowsTestBuildInclude ? { include: windowsTestBuildInclude } : {}),
  },
};
