#!/usr/bin/env bash
# Build, upload, and verify a Collabute Dev macOS release to Vercel Blob /dev/.
# Usage: ./scripts/release-dev-mac.sh [patch|minor|major]

set -euo pipefail

cd "$(dirname "$0")/.."

ENVIRONMENT="dev"
BUMP_TYPE="${1:-patch}"

if [[ ! "$BUMP_TYPE" =~ ^(patch|minor|major)$ ]]; then
  echo "Usage: ./scripts/release-dev-mac.sh [patch|minor|major]"
  exit 1
fi

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "Collabute Dev macOS releases must be built on macOS."
  exit 1
fi

if [[ ! -f .env.release ]]; then
  echo "Missing .env.release in repo root."
  exit 1
fi

while IFS= read -r line || [[ -n "$line" ]]; do
  [[ "$line" =~ ^[[:space:]]*# ]] && continue
  [[ -z "${line// }" ]] && continue
  if [[ "$line" =~ ^([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]]; then
    key="${BASH_REMATCH[1]}"
    value="${BASH_REMATCH[2]}"
    [[ "$value" =~ ^\"(.*)\"$ ]] && value="${BASH_REMATCH[1]}"
    export "$key=$value"
  fi
done < .env.release

missing=()
[[ -z "${BLOB_READ_WRITE_TOKEN:-}" ]] && missing+=("BLOB_READ_WRITE_TOKEN")
[[ -z "${COLLABUTE_UPDATE_BASE_URL:-}" && -z "${COLLABUTE_UPDATE_URL:-}" ]] &&
  missing+=("COLLABUTE_UPDATE_BASE_URL")
[[ -z "${MAC_CSC_LINK:-}" ]] && missing+=("MAC_CSC_LINK")
cert_password="${MAC_CSC_KEY_PASSWORD:-${MAC_CSC_PASSWORD:-}}"
[[ -z "$cert_password" ]] && missing+=("MAC_CSC_KEY_PASSWORD")
[[ -z "${APPLE_ID:-}" ]] && missing+=("APPLE_ID")
[[ -z "${APPLE_PASSWORD:-${APPLE_APP_SPECIFIC_PASSWORD:-}}" ]] && missing+=("APPLE_PASSWORD")

if ((${#missing[@]} > 0)); then
  echo "Missing required .env.release values:"
  printf '  - %s\n' "${missing[@]}"
  exit 1
fi

export RELEASE_VERSION
RELEASE_VERSION="$(
  node scripts/resolve-release-version.cjs "$BUMP_TYPE" "$ENVIRONMENT"
)"
echo "Building Collabute Dev ${RELEASE_VERSION} for macOS..."
./build-with-env.sh "$ENVIRONMENT" skip

echo ""
echo "Uploading to Vercel Blob (${ENVIRONMENT}/)..."
UPLOAD_LOG="$(mktemp)"
./scripts/upload-release.sh "$ENVIRONMENT" 2>&1 | tee "$UPLOAD_LOG"

echo ""
echo "Verifying published macOS release..."
bun run verify-release "$ENVIRONMENT" mac

DMG_URL="$(grep '^macOS DMG:' "$UPLOAD_LOG" | sed 's/^macOS DMG: //' || true)"
ZIP_URL="$(grep '^macOS ZIP:' "$UPLOAD_LOG" | sed 's/^macOS ZIP: //' || true)"
BASE_URL="${COLLABUTE_UPDATE_BASE_URL:-${COLLABUTE_UPDATE_URL%/latest-mac.yml}}"
BASE_URL="${BASE_URL%/}/${ENVIRONMENT}"

if [[ -z "$DMG_URL" ]]; then
  DMG_FILE="$(ls -1 "out/make/${ENVIRONMENT}"/*.dmg 2>/dev/null | head -n 1 || true)"
  if [[ -n "$DMG_FILE" ]]; then
    DMG_URL="${BASE_URL}/$(basename "$DMG_FILE")"
  fi
fi

if [[ -z "$ZIP_URL" ]]; then
  ZIP_FILE="$(ls -1 "out/make/${ENVIRONMENT}"/*.zip 2>/dev/null | head -n 1 || true)"
  if [[ -n "$ZIP_FILE" ]]; then
    ZIP_URL="${BASE_URL}/$(basename "$ZIP_FILE")"
  fi
fi

rm -f "$UPLOAD_LOG"

echo ""
echo "═══════════════════════════════════════════════════════════"
echo "Collabute Dev macOS release ready"
echo "═══════════════════════════════════════════════════════════"
echo ""
if [[ -n "$DMG_URL" ]]; then
  echo "DMG:  $DMG_URL"
fi
if [[ -n "$ZIP_URL" ]]; then
  echo "ZIP:  $ZIP_URL"
fi
echo "Feed: ${BASE_URL}/latest-mac.yml"
echo ""
echo "Testers can install Collabute Dev alongside production Collabute."
