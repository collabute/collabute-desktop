#!/usr/bin/env bash
# Run Collabute Desktop locally (Electron Forge) against the develop backend.
# Usage: bun run dev:develop

set -euo pipefail

cd "$(dirname "$0")/.."

export COLLABUTE_API_URL="https://collabute-gateway-dev.up.railway.app"
export COLLABUTE_WS_URL="https://collabute-gateway-dev.up.railway.app"
export COLLABUTE_RELEASE_ENV="dev"
export COLLABUTE_PRODUCT_NAME="Collabute Dev"
export COLLABUTE_APP_BUNDLE_ID="com.collabute.desktop.dev"
export COLLABUTE_PROTOCOL_SCHEME="collabute-dev"
export COLLABUTE_SPEECH_HELPER_BUNDLE_ID="com.collabute.desktop.dev.speech-helper"
export COLLABUTE_UPDATER_CACHE_DIR="Collabute-Dev-updater"
export COLLABUTE_AUTH_CLIENT="desktop-dev"
export VITE_API_URL="$COLLABUTE_API_URL"
export VITE_POSTHOG_API_KEY="${VITE_POSTHOG_API_KEY:-phc_vwVfxLQmovEAV2b6HqVomFrLb57Oz2m4Sp9GdQM3zMw}"
export VITE_POSTHOG_HOST="${VITE_POSTHOG_HOST:-https://us.i.posthog.com}"

echo "Starting Collabute Desktop against develop environment"
echo "  API URL: $COLLABUTE_API_URL"
echo "  WS URL: $COLLABUTE_WS_URL"
echo "  Release env: $COLLABUTE_RELEASE_ENV"
echo "  Auth client: $COLLABUTE_AUTH_CLIENT"
echo ""

exec bun x electron-forge start
