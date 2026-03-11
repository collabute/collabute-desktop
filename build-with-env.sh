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

run_release_build() {
  case "$TARGET_PLATFORM" in
    darwin)
      echo "Building native macOS audio binary..."
      ./native/build.sh

      echo "Packaging macOS release artifacts..."
      bun run dist:mac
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
    export COLLABUTE_API_URL="https://collabute-gateway-dev.up.railway.app"
    export COLLABUTE_WS_URL="https://collabute-meeting-service-dev.up.railway.app"
    export COLLABUTE_RELEASE_ENV="dev"
    ;;
  uat)
    export COLLABUTE_API_URL="https://collabute-gateway-uat.up.railway.app"
    export COLLABUTE_WS_URL="https://collabute-meeting-service-uat.up.railway.app"
    export COLLABUTE_RELEASE_ENV="uat"
    ;;
  production)
    export COLLABUTE_API_URL="https://api.collabute.ai"
    export COLLABUTE_WS_URL="https://collabute-meeting-service-prod.up.railway.app"
    export COLLABUTE_RELEASE_ENV="production"
    ;;
  local)
    export COLLABUTE_API_URL="http://localhost:8080"
    export COLLABUTE_WS_URL="http://localhost:3001"
    export COLLABUTE_RELEASE_ENV="local"
    ;;
  *)
    echo "Invalid environment: $ENVIRONMENT" >&2
    echo "Valid options: dev, uat, production, local" >&2
    exit 1
    ;;
esac

UPDATE_BASE_URL="$(resolve_update_base_url)"
if [ -n "$UPDATE_BASE_URL" ]; then
  export COLLABUTE_UPDATE_BASE_URL="$UPDATE_BASE_URL"
  export COLLABUTE_UPDATE_URL="${UPDATE_BASE_URL}/${COLLABUTE_RELEASE_ENV}"
else
  export COLLABUTE_UPDATE_URL=""
fi

export VITE_API_URL="$COLLABUTE_API_URL"
export VITE_POSTHOG_API_KEY="${VITE_POSTHOG_API_KEY:-phc_vwVfxLQmovEAV2b6HqVomFrLb57Oz2m4Sp9GdQM3zMw}"
export VITE_POSTHOG_HOST="${VITE_POSTHOG_HOST:-https://us.i.posthog.com}"
# These names come from the Electron Forge Vite plugin convention:
# - MAIN_WINDOW_VITE_NAME identifies the renderer entry/window name
# - MAIN_WINDOW_VITE_DEV_SERVER_URL is only populated in dev; we force it empty
#   here so release builds load files from disk instead of a dev server
# - MAIN_WINDOW_VITE_BUNDLE_DIR tells the Vite configs where to write the
#   packaged production assets that electron-builder will bundle
export MAIN_WINDOW_VITE_NAME="main_window"
export MAIN_WINDOW_VITE_DEV_SERVER_URL=""
export MAIN_WINDOW_VITE_BUNDLE_DIR="app-build"
export NODE_ENV="production"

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
echo "  Update URL: ${COLLABUTE_UPDATE_URL:-not configured}"
echo "  PostHog host: ${VITE_POSTHOG_HOST}"
echo ""

echo "Installing dependencies..."
bun install --frozen-lockfile

ENV_BACKUP=""
if [ "$ENVIRONMENT" != "local" ] && [ -f .env ]; then
  ENV_BACKUP="${TMPDIR:-/tmp}/.env.backup.collabute.$$"
  mv .env "$ENV_BACKUP"
  echo "Moved .env out of the build context"
fi

echo "Cleaning previous build output..."
rm -rf .vite app-build dist out/release "$BUILD_OUT_DIR"

if [ "$TARGET_PLATFORM" = "darwin" ] && [ -z "${CSC_LINK:-}" ] && [ -z "${CSC_NAME:-}" ]; then
  export CSC_IDENTITY_AUTO_DISCOVERY="${CSC_IDENTITY_AUTO_DISCOVERY:-false}"
fi

echo "Building Vite bundles..."
bun run build:release

run_release_build

echo "Staging release artifacts..."
bun run scripts/stage-release.ts "$ENVIRONMENT" "$TARGET_PLATFORM"

show_release_summary
