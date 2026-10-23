#!/usr/bin/env bash
# Run Collabute Desktop locally (Electron Forge) against the develop backend.
# Usage: bun run dev:develop

set -euo pipefail

cd "$(dirname "$0")/.."

export COLLABUTE_API_URL="https://api-dev.collabute.ai"
export COLLABUTE_WS_URL="https://api-dev.collabute.ai"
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

# Flow Live experiment: FLOW_LIVE=1 bun run dev:develop. The voice agent
# talks through a realtime model (AI Gateway key read from DEV SSM; it stays
# in the main process).
if [ "${FLOW_LIVE:-0}" = "1" ]; then
  export COLLABUTE_FLOW_LIVE=1
  if [ -z "${AI_GATEWAY_API_KEY:-}" ]; then
    AI_GATEWAY_API_KEY="$(AWS_REGION=us-east-1 aws ssm get-parameter \
      --name /collabute/dev/gateway/AI_GATEWAY_API_KEY --with-decryption \
      --query Parameter.Value --output text 2>/dev/null || true)"
    export AI_GATEWAY_API_KEY
  fi
  if [ -z "$AI_GATEWAY_API_KEY" ]; then
    echo "FLOW_LIVE=1 needs AI_GATEWAY_API_KEY (run 'aws login' first)" >&2
    exit 1
  fi
  echo "  Flow Live: ${COLLABUTE_FLOW_LIVE_MODEL:-spacexai/grok-voice-3.0}"
fi

echo "Starting Collabute Desktop against develop environment"
echo "  API URL: $COLLABUTE_API_URL"
echo "  WS URL: $COLLABUTE_WS_URL"
echo "  Release env: $COLLABUTE_RELEASE_ENV"
echo "  Auth client: $COLLABUTE_AUTH_CLIENT"
echo ""

exec bun x electron-forge start
