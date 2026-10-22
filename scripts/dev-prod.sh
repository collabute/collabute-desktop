#!/usr/bin/env bash
# Run Collabute Desktop locally (Electron Forge) against the production backend.
# Usage: bun run dev:prod
#
# Production only accepts the "desktop" sign-in client and the collabute://
# callback, so quit the installed Collabute app before signing in here.

set -euo pipefail

cd "$(dirname "$0")/.."

export COLLABUTE_API_URL="https://api.collabute.ai"
export COLLABUTE_WS_URL="https://api.collabute.ai"
export COLLABUTE_RELEASE_ENV="local-prod"
export COLLABUTE_PRODUCT_NAME="Collabute Local"
export COLLABUTE_AUTH_CLIENT="desktop"
export VITE_API_URL="$COLLABUTE_API_URL"
export VITE_POSTHOG_API_KEY="${VITE_POSTHOG_API_KEY:-phc_vwVfxLQmovEAV2b6HqVomFrLb57Oz2m4Sp9GdQM3zMw}"
export VITE_POSTHOG_HOST="${VITE_POSTHOG_HOST:-https://us.i.posthog.com}"

echo "Starting Collabute Desktop against production"
echo "  API URL: $COLLABUTE_API_URL"
echo "  Quit the installed Collabute app first so sign-in returns here."
echo ""

exec bun x electron-forge start
