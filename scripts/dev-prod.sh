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

# Flow Live and Surfaces are on by default here, as in the packaged app
# (FLOW_LIVE=0 / SURFACES=0 bun run dev:prod turns them off). Flow Live's
# session token comes from the gateway (POST /api/ai/realtime-voice-token).
# FLOW_LIVE_TOKEN=local plus AI_GATEWAY_API_KEY in the environment mints it
# locally instead (dev builds only; the key stays in the main process).
export COLLABUTE_SURFACES="${SURFACES:-1}"
if [ "${FLOW_LIVE:-1}" = "1" ]; then
  export COLLABUTE_FLOW_LIVE=1
  if [ "${FLOW_LIVE_TOKEN:-gateway}" = "local" ] && [ -n "${AI_GATEWAY_API_KEY:-}" ]; then
    export AI_GATEWAY_API_KEY
    export COLLABUTE_FLOW_LIVE_TOKEN=local
    echo "  Flow Live: local key, ${COLLABUTE_FLOW_LIVE_MODEL:-spacexai/grok-voice-3.0}"
  else
    echo "  Flow Live: gateway token"
  fi
else
  export COLLABUTE_FLOW_LIVE=0
fi

echo "Starting Collabute Desktop against production"
echo "  API URL: $COLLABUTE_API_URL"
echo "  Quit the installed Collabute app first so sign-in returns here."
echo ""

exec bun x electron-forge start
