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

# Flow Live is on by default (FLOW_LIVE=0 bun run dev:develop turns it off).
# Obvee talks through a realtime model; the session token comes from the
# gateway (POST /api/ai/realtime-voice-token), as in the shipped app.
# FLOW_LIVE_TOKEN=local mints it with an AI Gateway key instead (dev only).
# The key comes from the environment, then the login keychain, then DEV SSM
# (saved to the keychain so later runs don't need `aws login`), and stays in
# the main process.
KEYCHAIN_SERVICE="collabute-dev-ai-gateway"
# Surfaces are on by default here (SURFACES=0 bun run dev:develop turns them off).
export COLLABUTE_SURFACES="${SURFACES:-1}"
if [ "${FLOW_LIVE:-1}" = "1" ]; then
  export COLLABUTE_FLOW_LIVE=1
  if [ "${FLOW_LIVE_TOKEN:-gateway}" = "local" ]; then
    if [ -z "${AI_GATEWAY_API_KEY:-}" ]; then
      AI_GATEWAY_API_KEY="$(security find-generic-password -s "$KEYCHAIN_SERVICE" -w 2>/dev/null || true)"
    fi
    if [ -z "${AI_GATEWAY_API_KEY:-}" ]; then
      AI_GATEWAY_API_KEY="$(AWS_REGION=us-east-1 aws ssm get-parameter \
        --name /collabute/dev/gateway/AI_GATEWAY_API_KEY --with-decryption \
        --query Parameter.Value --output text 2>/dev/null || true)"
      if [ -n "$AI_GATEWAY_API_KEY" ]; then
        # Through stdin so the key never shows up in the process list.
        printf 'add-generic-password -U -s %s -a %s -w %s\n' "$KEYCHAIN_SERVICE" "$USER" "$AI_GATEWAY_API_KEY" \
          | security -i >/dev/null 2>&1 || true
      fi
    fi
    if [ -n "${AI_GATEWAY_API_KEY:-}" ]; then
      export AI_GATEWAY_API_KEY
      export COLLABUTE_FLOW_LIVE_TOKEN=local
      echo "  Flow Live: local key, ${COLLABUTE_FLOW_LIVE_MODEL:-spacexai/grok-voice-3.0}"
    else
      echo "  Flow Live: gateway token (no local AI Gateway key; run 'aws login' once, then restart)" >&2
    fi
  else
    echo "  Flow Live: gateway token"
  fi
else
  export COLLABUTE_FLOW_LIVE=0
fi

echo "Starting Collabute Desktop against develop environment"
echo "  API URL: $COLLABUTE_API_URL"
echo "  WS URL: $COLLABUTE_WS_URL"
echo "  Release env: $COLLABUTE_RELEASE_ENV"
echo "  Auth client: $COLLABUTE_AUTH_CLIENT"
echo ""

exec bun x electron-forge start
