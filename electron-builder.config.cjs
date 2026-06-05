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
const productName = process.env.COLLABUTE_PRODUCT_NAME || "Collabute";
const appId = process.env.COLLABUTE_APP_BUNDLE_ID || "com.collabute.desktop";
const protocolScheme = process.env.COLLABUTE_PROTOCOL_SCHEME || "collabute";
const protocolLabel =
  protocolScheme === "collabute" ? "Collabute" : productName;
const updaterCacheDirName =
  process.env.COLLABUTE_UPDATER_CACHE_DIR || "Collabute-updater";


/** @type {import('electron-builder').Configuration} */
module.exports = {
  appId,
  productName,
  asar: true,
  npmRebuild: false,
  asarUnpack: ["node_modules/@ban-dal/**"],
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
    "!src{,/**/*}",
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
  publish: publishUrl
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
    artifactName: "Collabute-macOS-${arch}.${ext}",
    target: ["dmg", "zip"],
    hardenedRuntime: true,
    entitlements: "entitlements.mac.plist",
    entitlementsInherit: "entitlements.mac.plist",
    gatekeeperAssess: false,
    extendInfo: {
      CFBundleName: productName,
      CFBundleDisplayName: productName,
      NSMicrophoneUsageDescription:
        "Collabute needs microphone access to record your voice during meetings.",
      NSScreenCaptureUsageDescription:
        "Collabute needs screen recording permission to capture meeting audio from your system.",
      NSCalendarsUsageDescription:
        "Collabute needs calendar access to detect and sync your upcoming meetings.",
      LSUIElement: false,
    },
    extraResources: [
      {
        from: path.join("resources", "bin", "collabute-audio"),
        to: path.join("bin", "collabute-audio"),
      },
    ],
  },
  dmg: {
    icon: "assets/icons/app-icon.icns",
  },
  win: {
    icon: "assets/icons/app-icon.ico",
    artifactName: "Collabute-windows-${arch}-${version}.${ext}",
    target: ["nsis"],
  },
  nsis: {
    artifactName: "Collabute-windows-${arch}-${version}-Setup.${ext}",
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: false,
    createDesktopShortcut: "always",
    shortcutName: "Collabute",
    deleteAppDataOnUninstall: false,
  },
};
