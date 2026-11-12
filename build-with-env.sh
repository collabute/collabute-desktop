#!/usr/bin/env bash

set -euo pipefail

# Build script for Collabute Desktop with environment variables.
# Usage:
#   ./build-with-env.sh <environment> [version-bump]
# Examples:
#   ./build-with-env.sh dev patch
#   VERSION_BUMP=skip ./build-with-env.sh production

load_env_release() {
  [ ! -f .env.release ] && return

  while IFS= read -r line || [ -n "$line" ]; do
    [[ "$line" =~ ^[[:space:]]*# ]] && continue
    [[ -z "${line// }" ]] && continue

    if [[ "$line" =~ ^([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]]; then
      local key="${BASH_REMATCH[1]}"
      local value="${BASH_REMATCH[2]}"
      [[ "$value" =~ ^\"(.*)\"$ ]] && value="${BASH_REMATCH[1]}"
      export "$key=$value"
    fi
  done < .env.release

  echo "Loaded .env.release configuration"
}

restore_env() {
  if [ -n "${ENV_BACKUP:-}" ] && [ -f "$ENV_BACKUP" ]; then
    mv "$ENV_BACKUP" .env
    echo "Restored .env file"
  fi
}

detect_host_platform() {
  # The build flow is platform-specific after bundling:
  # - macOS builds the native audio helper and packages DMG/ZIP artifacts
  # - Windows packages the NSIS installer
  # We normalize the shell/OS result into Electron's platform names so the rest
  # of the script can branch on one consistent value.
  case "$(uname -s)" in
    Darwin)
      printf "darwin"
      ;;
    MINGW*|MSYS*|CYGWIN*)
      printf "win32"
      ;;
    *)
      echo "Unsupported host platform: $(uname -s)" >&2
      exit 1
      ;;
  esac
}

detect_host_arch() {
  # Maps uname -m to Electron/Forge's arch naming (used in out/<Product>-darwin-<arch>
  # and in release artifact filenames) so packaging works unmodified on either an
  # Apple Silicon or an Intel build machine.
  case "$(uname -m)" in
    arm64)
      printf "arm64"
      ;;
    x86_64)
      printf "x64"
      ;;
    *)
      echo "Unsupported host arch: $(uname -m)" >&2
      exit 1
      ;;
  esac
}

normalize_update_base_url() {
  local value="${1:-}"
  value="${value%/}"
  value="${value%/latest.yml}"
  value="${value%/latest-mac.yml}"
  printf "%s" "$value"
}

resolve_update_base_url() {
  if [ -n "${COLLABUTE_UPDATE_BASE_URL:-}" ]; then
    normalize_update_base_url "$COLLABUTE_UPDATE_BASE_URL"
    return
  fi

  if [ -n "${COLLABUTE_UPDATE_URL:-}" ]; then
    normalize_update_base_url "$COLLABUTE_UPDATE_URL"
    return
  fi

  printf ""
}

bump_version() {
  local bump="$1"

  bun -e '
    const bump = process.argv[1];
    const pkg = require("./package.json");
    const [major, minor, patch] = pkg.version.split(".").map(Number);

    if (bump === "major") {
      pkg.version = `${major + 1}.0.0`;
    } else if (bump === "minor") {
      pkg.version = `${major}.${minor + 1}.0`;
    } else if (bump === "patch") {
      pkg.version = `${major}.${minor}.${patch + 1}`;
    }

    require("node:fs").writeFileSync(
      "./package.json",
      JSON.stringify(pkg, null, 2) + "\n"
    );
    console.log(pkg.version);
  ' "$bump"
}

set_version() {
  local version="$1"

  bun -e '
    const version = process.argv[1];
    const pkg = require("./package.json");

    pkg.version = version;

    require("node:fs").writeFileSync(
      "./package.json",
      JSON.stringify(pkg, null, 2) + "\n"
    );
    console.log(pkg.version);
  ' "$version"
}

has_forge_apple_credentials() {
  [ -n "${APPLE_ID:-}" ] &&
    [ -n "${APPLE_PASSWORD:-}" ] &&
    [ -n "${APPLE_TEAM_ID:-}" ] &&
    [ -n "${MAC_CSC_LINK:-}" ] &&
    [ -n "${MAC_CSC_KEY_PASSWORD:-${MAC_CSC_PASSWORD:-}}" ]
}

# Writes a small per-arch sidecar (out/make/<zip>.metadata.json) describing
# one macOS artifact. This is intentionally NOT the final latest-mac.yml:
# when arm64 and x64 are built on separate CI runners, each only knows about
# its own artifact, and independently writing+uploading a single-arch
# latest-mac.yml would race and clobber whichever arch uploads last. The
# metadata sidecar lets a later step (locally: the same run; in CI: the
# merge-macos-release job) combine however many archs actually got built
# into one manifest.
write_mac_artifact_metadata() {
  local zip_path="$1"
  local arch="$2"
  local zip_name
  local zip_size
  local zip_sha512
  local version

  zip_name="$(basename "$zip_path")"
  zip_size="$(stat -f%z "$zip_path" 2>/dev/null || stat -c%s "$zip_path" 2>/dev/null)"
  zip_sha512="$(bun -e '
    const { createHash } = require("node:crypto");
    const { readFileSync } = require("node:fs");
    const filePath = process.argv[1];
    console.log(createHash("sha512").update(readFileSync(filePath)).digest("base64"));
  ' "$zip_path")"
  version="$(bun -e 'console.log(require("./package.json").version)')"

  bun -e '
    const fs = require("node:fs");
    const [, outPath, url, sha512, size, version, arch] = process.argv;
    fs.writeFileSync(
      outPath,
      JSON.stringify({ url, sha512, size: Number(size), version, arch }, null, 2) + "\n"
    );
  ' "out/make/${zip_name}.metadata.json" "$zip_name" "$zip_sha512" "$zip_size" "$version" "$arch"
}

# Combines every macOS artifact metadata sidecar present in out/make into one
# latest-mac.yml. With one sidecar (local single-arch release, same as
# before this change) it produces a single-entry manifest. With two (the CI
# merge-macos-release job, after downloading both arch jobs' artifacts) it
# produces a two-entry manifest, each tagged with `arch:` so electron-updater's
# MacUpdater picks the right one for the running app.
create_latest_mac_manifest() {
  local metadata_files=()
  local metadata_file

  while IFS= read -r -d '' metadata_file; do
    metadata_files+=("$metadata_file")
  done < <(find out/make -maxdepth 1 -name "*.metadata.json" -print0 | sort -z)

  if [ "${#metadata_files[@]}" -eq 0 ]; then
    echo "No macOS artifact metadata found to build latest-mac.yml" >&2
    exit 1
  fi

  bun -e '
    const fs = require("node:fs");
    const paths = process.argv.slice(1);
    const entries = paths.map((p) => JSON.parse(fs.readFileSync(p, "utf8")));

    const versions = new Set(entries.map((e) => e.version));
    if (versions.size > 1) {
      console.error(`Mismatched versions across macOS artifacts: ${[...versions].join(", ")}`);
      process.exit(1);
    }

    // arm64 first when present, so the top-level path/sha512 fields (kept
    // for back-compat with anything reading the single-artifact shape)
    // consistently point at the arm64 build.
    entries.sort((a, b) => (a.arch === "arm64" ? -1 : b.arch === "arm64" ? 1 : 0));

    const primary = entries[0];
    const lines = [`version: ${primary.version}`, "files:"];
    for (const entry of entries) {
      lines.push(`  - url: ${entry.url}`);
      lines.push(`    sha512: ${entry.sha512}`);
      lines.push(`    size: ${entry.size}`);
      lines.push(`    arch: ${entry.arch}`);
    }
    lines.push(`path: ${primary.url}`);
    lines.push(`sha512: ${primary.sha512}`);
    lines.push(`releaseDate: ${new Date().toISOString()}`);
    fs.writeFileSync("out/make/latest-mac.yml", lines.join("\n") + "\n");
  ' "${metadata_files[@]}"
}

apply_release_identity() {
  export COLLABUTE_PRODUCT_NAME="${COLLABUTE_PRODUCT_NAME:-Collabute}"
  export COLLABUTE_APP_BUNDLE_ID="${COLLABUTE_APP_BUNDLE_ID:-com.collabute.desktop}"
  export COLLABUTE_PROTOCOL_SCHEME="${COLLABUTE_PROTOCOL_SCHEME:-collabute}"
  export COLLABUTE_SPEECH_HELPER_BUNDLE_ID="${COLLABUTE_SPEECH_HELPER_BUNDLE_ID:-com.collabute.desktop.speech-helper}"
  export COLLABUTE_UPDATER_CACHE_DIR="${COLLABUTE_UPDATER_CACHE_DIR:-Collabute-updater}"
  export COLLABUTE_AUTH_CLIENT="${COLLABUTE_AUTH_CLIENT:-desktop}"
}

ensure_macos_forge_native_abi() {
  local node_abi node_gyp_script node_version

  if node -e "require('macos-alias')" >/dev/null 2>&1; then
    return
  fi

  node_version="$(node -p 'process.version')"
  node_abi="$(node -p 'process.versions.modules')"
  echo "Rebuilding macos-alias for ${node_version} (ABI ${node_abi})..."

  node_gyp_script="$(node -p 'require.resolve("node-gyp/bin/node-gyp.js")' 2>/dev/null || true)"
  if [ -z "$node_gyp_script" ]; then
    echo "node-gyp is required to rebuild the macos-alias native module for Electron Forge" >&2
    exit 1
  fi

  node "$node_gyp_script" rebuild --directory node_modules/macos-alias

  if ! node -e "require('macos-alias')" >/dev/null 2>&1; then
    echo "macos-alias still cannot load with ${node_version} after rebuilding" >&2
    exit 1
  fi
}

package_macos_with_forge() {
  local app_path dmg_name zip_name dmg_file zip_file zip_path version
  local product_name packaged_dir packaged_app mac_arch

  product_name="${COLLABUTE_PRODUCT_NAME:-Collabute}"
  mac_arch="$(detect_host_arch)"
  packaged_dir="out/${product_name}-darwin-${mac_arch}"
  packaged_app="${packaged_dir}/${product_name}.app"

  echo "Building native macOS audio binary..."
  ./native/build.sh
  version="$(bun -e 'console.log(require("./package.json").version)')"

  if has_forge_apple_credentials; then
    echo "Installing macOS signing certificate for Electron Forge..."
    bash ./scripts/install-macos-signing-cert.sh
    echo "Packaging macOS release artifacts with Electron Forge..."
    bun run make

    dmg_file="$(find out/make -name "*.dmg" -type f | head -n 1)"
    zip_file="$(find out/make -path "*/zip/darwin/*/*.zip" -type f | head -n 1)"

    if [ -z "$dmg_file" ] || [ -z "$zip_file" ]; then
      echo "Expected Forge macOS artifacts were not created" >&2
      exit 1
    fi

    dmg_name="Collabute-macOS-${mac_arch}-${version}-${BUILD_SUFFIX}.dmg"
    zip_name="Collabute-macOS-${mac_arch}-${version}-${BUILD_SUFFIX}.zip"
    mv "$dmg_file" "$(dirname "$dmg_file")/$dmg_name"
    mv "$zip_file" "$(dirname "$zip_file")/$zip_name"
    zip_path="$(dirname "$zip_file")/$zip_name"
  else
    echo "Packaging macOS app with Electron Forge..."
    bun run package

    app_path="$packaged_app"
    if [ ! -d "$app_path" ]; then
      echo "Expected packaged app not found at $app_path" >&2
      exit 1
    fi

    echo "Signing packaged app ad-hoc for local development..."
    find "$app_path/Contents/Frameworks" -type f -name "*.dylib" -exec codesign --force --sign - {} \; 2>/dev/null || true
    find "$app_path/Contents/Frameworks" -type d -name "*.framework" -exec codesign --force --sign - {} \; 2>/dev/null || true
    find "$app_path/Contents/Frameworks" -type d -name "*.app" -exec codesign --force --sign - {} \; 2>/dev/null || true
    codesign --force --sign - --entitlements ./entitlements.mac.plist "$app_path" >/dev/null 2>&1 || true

    mkdir -p "out/make/zip/darwin/${mac_arch}"
    dmg_name="Collabute-macOS-${mac_arch}-${version}-${BUILD_SUFFIX}.dmg"
    zip_name="Collabute-macOS-${mac_arch}-${version}-${BUILD_SUFFIX}.zip"

    rm -rf out/dmg-staging
    mkdir -p out/dmg-staging
    cp -R "$app_path" out/dmg-staging/
    ln -s /Applications out/dmg-staging/Applications

    hdiutil create \
      -volname "$product_name" \
      -srcfolder "out/dmg-staging" \
      -ov \
      -format UDZO \
      "out/make/${dmg_name}"

    rm -rf out/dmg-staging

    (
      cd "$packaged_dir"
      zip -r -y "../make/zip/darwin/${mac_arch}/${zip_name}" "${product_name}.app" >/dev/null
    )
    zip_path="out/make/zip/darwin/${mac_arch}/${zip_name}"
  fi

  bun run scripts/verify-packaged-os-bridge.ts "$packaged_app"

  write_mac_artifact_metadata "$zip_path" "$mac_arch"

  if [ "${COLLABUTE_MAC_STAGE_ONLY:-false}" != "true" ]; then
    create_latest_mac_manifest
  fi
}

run_release_build() {
  case "$TARGET_PLATFORM" in
    darwin)
      package_macos_with_forge
      ;;
    win32)
      echo "Packaging Windows release artifacts..."
      bun run dist:win
      ;;
  esac
}

show_release_summary() {
  echo ""
  echo "Build complete for ${TARGET_PLATFORM} (${ENVIRONMENT})"
  echo ""
  echo "Release files staged in ${BUILD_OUT_DIR}:"
  ls -la "$BUILD_OUT_DIR"
  echo ""
  echo "Upload with: bun run upload-release ${ENVIRONMENT}"
}

is_azure_windows_signing_configured() {
  [ -n "${AZURE_ARTIFACT_SIGNING_ENDPOINT:-}" ] &&
    [ -n "${AZURE_ARTIFACT_SIGNING_ACCOUNT_NAME:-}" ] &&
    [ -n "${AZURE_ARTIFACT_SIGNING_CERT_PROFILE_NAME:-}" ]
}

apply_platform_signing_env() {
  case "$TARGET_PLATFORM" in
    darwin)
      if [ -z "${APPLE_PASSWORD:-}" ] && [ -n "${APPLE_APP_SPECIFIC_PASSWORD:-}" ]; then
        export APPLE_PASSWORD="$APPLE_APP_SPECIFIC_PASSWORD"
      fi

      if [ -z "${CSC_LINK:-}" ] && [ -n "${MAC_CSC_LINK:-}" ]; then
        export CSC_LINK="$MAC_CSC_LINK"
      fi

      if [ -z "${CSC_KEY_PASSWORD:-}" ] && [ -n "${MAC_CSC_KEY_PASSWORD:-}" ]; then
        export CSC_KEY_PASSWORD="$MAC_CSC_KEY_PASSWORD"
      fi

      if [ -z "${CSC_KEY_PASSWORD:-}" ] && [ -n "${MAC_CSC_PASSWORD:-}" ]; then
        export CSC_KEY_PASSWORD="$MAC_CSC_PASSWORD"
      fi
      ;;
    win32)
      if is_azure_windows_signing_configured; then
        export CSC_IDENTITY_AUTO_DISCOVERY="${CSC_IDENTITY_AUTO_DISCOVERY:-false}"
      fi

      if [ -z "${CSC_LINK:-}" ] && [ -n "${WIN_CSC_LINK:-}" ]; then
        export CSC_LINK="$WIN_CSC_LINK"
      fi

      if [ -z "${CSC_KEY_PASSWORD:-}" ] && [ -n "${WIN_CSC_KEY_PASSWORD:-}" ]; then
        export CSC_KEY_PASSWORD="$WIN_CSC_KEY_PASSWORD"
      fi
      ;;
  esac
}

trap restore_env EXIT

if [ -f .env.release ]; then
  load_env_release
fi

ENVIRONMENT="${1:-local}"
TARGET_PLATFORM="$(detect_host_platform)"
BUILD_OUT_DIR="out/make/${ENVIRONMENT}"

echo "Building Collabute Desktop for ${ENVIRONMENT} on ${TARGET_PLATFORM}"

case "$ENVIRONMENT" in
  dev)
    export COLLABUTE_API_URL="https://api-dev.collabute.ai"
    export COLLABUTE_WS_URL="https://api-dev.collabute.ai"
    export COLLABUTE_RELEASE_ENV="dev"
    BUILD_SUFFIX="Dev"
    export COLLABUTE_PRODUCT_NAME="Collabute Dev"
    export COLLABUTE_APP_BUNDLE_ID="com.collabute.desktop.dev"
    export COLLABUTE_PROTOCOL_SCHEME="collabute-dev"
    export COLLABUTE_SPEECH_HELPER_BUNDLE_ID="com.collabute.desktop.dev.speech-helper"
    export COLLABUTE_UPDATER_CACHE_DIR="Collabute-Dev-updater"
    export COLLABUTE_AUTH_CLIENT="desktop-dev"
    ;;
  production)
    export COLLABUTE_API_URL="https://api.collabute.ai"
    export COLLABUTE_WS_URL="https://api.collabute.ai"
    export COLLABUTE_RELEASE_ENV="production"
    BUILD_SUFFIX="Production"
    ;;
  local)
    export COLLABUTE_API_URL="http://localhost:8080"
    export COLLABUTE_WS_URL="http://localhost:8080"
    export COLLABUTE_RELEASE_ENV="local"
    BUILD_SUFFIX="Local"
    ;;
  *)
    echo "Invalid environment: $ENVIRONMENT" >&2
    echo "Valid options: dev, production, local" >&2
    exit 1
    ;;
esac

apply_release_identity

UPDATE_BASE_URL="$(resolve_update_base_url)"
if [ -n "$UPDATE_BASE_URL" ]; then
  export COLLABUTE_UPDATE_BASE_URL="$UPDATE_BASE_URL"
  export COLLABUTE_UPDATE_URL="${UPDATE_BASE_URL}/${COLLABUTE_RELEASE_ENV}"
else
  export COLLABUTE_UPDATE_URL=""
fi

export VITE_API_URL="$COLLABUTE_API_URL"
if [ "${COLLABUTE_NO_ANALYTICS:-}" = "1" ]; then
  # Private test builds (.github/workflows/windows-test-build.yml): no
  # PostHog key in the main or renderer bundle, so no analytics, session
  # replay, error reports or main-process logs are sent to PostHog. Empty
  # values win over any .env file Vite would read.
  export VITE_POSTHOG_API_KEY=""
  export POSTHOG_API_KEY=""
  # Nor the usage events the renderer posts to the gateway
  # (src/renderer/lib/analytics/behavior.ts).
  export VITE_COLLABUTE_NO_ANALYTICS="1"
  ANALYTICS_SUMMARY="off (COLLABUTE_NO_ANALYTICS=1)"
else
  export VITE_POSTHOG_API_KEY="${VITE_POSTHOG_API_KEY:-phc_vwVfxLQmovEAV2b6HqVomFrLb57Oz2m4Sp9GdQM3zMw}"
  ANALYTICS_SUMMARY="PostHog (${VITE_POSTHOG_HOST:-https://us.i.posthog.com})"
fi
export VITE_POSTHOG_HOST="${VITE_POSTHOG_HOST:-https://us.i.posthog.com}"
export MAIN_WINDOW_VITE_NAME="main_window"
export MAIN_WINDOW_VITE_DEV_SERVER_URL=""

# Forge expects the default .vite layout from package.json's main entry.
# electron-builder uses a separate app-build layout for Windows release bundling.
if [ "$TARGET_PLATFORM" = "darwin" ]; then
  export MAIN_WINDOW_VITE_BUNDLE_DIR=".vite"
else
  export MAIN_WINDOW_VITE_BUNDLE_DIR="app-build"
fi

export NODE_ENV="production"

apply_platform_signing_env

if [ -n "${RELEASE_VERSION:-}" ]; then
  echo "Setting release version to ${RELEASE_VERSION}..."
  set_version "$RELEASE_VERSION"
else
  VERSION_BUMP="${VERSION_BUMP:-${2:-}}"
  if [ -z "$VERSION_BUMP" ] && [ -t 0 ]; then
    echo ""
    echo "Current version: $(bun -e 'console.log(require("./package.json").version)')"
    echo "Version bump: (1) major  (2) minor  (3) patch  (4) skip"
    read -r -p "Choice [1-4]: " choice
    case "$choice" in
      1) VERSION_BUMP="major" ;;
      2) VERSION_BUMP="minor" ;;
      3) VERSION_BUMP="patch" ;;
      *) VERSION_BUMP="skip" ;;
    esac
  fi

  if [ -n "$VERSION_BUMP" ] && [ "$VERSION_BUMP" != "skip" ]; then
    case "$VERSION_BUMP" in
      major|minor|patch)
        echo "Bumping version (${VERSION_BUMP})..."
        bump_version "$VERSION_BUMP"
        ;;
      *)
        echo "Invalid VERSION_BUMP: $VERSION_BUMP" >&2
        exit 1
        ;;
    esac
  fi
fi

echo ""
echo "Configuration:"
echo "  Version: $(bun -e 'console.log(require("./package.json").version)')"
echo "  API URL: $COLLABUTE_API_URL"
echo "  WS URL: $COLLABUTE_WS_URL"
echo "  Release env: $COLLABUTE_RELEASE_ENV"
echo "  Product name: $COLLABUTE_PRODUCT_NAME"
echo "  Bundle ID: $COLLABUTE_APP_BUNDLE_ID"
echo "  Protocol scheme: $COLLABUTE_PROTOCOL_SCHEME"
echo "  Update URL: ${COLLABUTE_UPDATE_URL:-not configured}"
echo "  PostHog host: ${VITE_POSTHOG_HOST}"
echo "  Analytics: ${ANALYTICS_SUMMARY}"
echo ""

echo "Installing dependencies..."
bun install --frozen-lockfile
bun run scripts/prepare-electron-builder-deps.ts
if [ "$TARGET_PLATFORM" = "darwin" ]; then
  ensure_macos_forge_native_abi
fi

ENV_BACKUP=""
if [ "$ENVIRONMENT" != "local" ] && [ -f .env ]; then
  ENV_BACKUP="${TMPDIR:-/tmp}/.env.backup.collabute.$$"
  mv .env "$ENV_BACKUP"
  echo "Moved .env out of the build context"
fi

echo "Cleaning previous build output..."
rm -rf .vite app-build dist out

if [ "$TARGET_PLATFORM" = "darwin" ] && [ -z "${CSC_LINK:-}" ] && [ -z "${CSC_NAME:-}" ]; then
  export CSC_IDENTITY_AUTO_DISCOVERY="${CSC_IDENTITY_AUTO_DISCOVERY:-false}"
fi

if [ "$TARGET_PLATFORM" = "win32" ] && is_azure_windows_signing_configured && [ -z "${CSC_LINK:-}" ]; then
  export CSC_IDENTITY_AUTO_DISCOVERY="${CSC_IDENTITY_AUTO_DISCOVERY:-false}"
fi

if [ "$TARGET_PLATFORM" = "win32" ]; then
  echo "Building Vite bundles..."
  bun run build:release
fi

run_release_build

echo "Staging release artifacts..."
bun run scripts/stage-release.ts "$ENVIRONMENT" "$TARGET_PLATFORM"

show_release_summary
