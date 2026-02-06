#!/bin/bash

# Build script for Collabute Desktop with environment variables
# Usage: ./build-with-env.sh <environment>
#   environment: dev, uat, production, or local (default: local)

set -e

# Function to restore .env on exit (success or failure)
restore_env() {
  if [ -n "$ENV_BACKUP" ] && [ -f "$ENV_BACKUP" ]; then
    mv "$ENV_BACKUP" .env
    echo "🔓 Restored .env file"
  fi
}
trap restore_env EXIT

ENVIRONMENT=${1:-local}

echo "🚀 Building Collabute Desktop for: $ENVIRONMENT"

# Set environment variables based on environment
case $ENVIRONMENT in
  dev)
    export COLLABUTE_API_URL="https://collabute-gateway-dev.up.railway.app"
    export COLLABUTE_WS_URL="https://collabute-meeting-service-dev.up.railway.app"
    # PostHog keys should be set from CI/CD secrets, not from .env
    # If not set, PostHog will gracefully disable (see posthog.ts)
    BUILD_SUFFIX="Dev"
    ;;
  uat)
    export COLLABUTE_API_URL="https://collabute-gateway-uat.up.railway.app"
    export COLLABUTE_WS_URL="https://collabute-meeting-service-uat.up.railway.app"
    BUILD_SUFFIX="UAT"
    ;;
  production)
    export COLLABUTE_API_URL="https://api.collabute.com"
    export COLLABUTE_WS_URL="https://ws.collabute.com"
    BUILD_SUFFIX="Production"
    ;;
  local)
    export COLLABUTE_API_URL="http://localhost:8080"
    export COLLABUTE_WS_URL="http://localhost:3001"
    BUILD_SUFFIX="Local"
    ;;
  *)
    echo "❌ Invalid environment: $ENVIRONMENT"
    echo "Valid options: dev, uat, production, local"
    exit 1
    ;;
esac

echo "📝 Configuration:"
echo "   API URL: $COLLABUTE_API_URL"
echo "   WS URL:  $COLLABUTE_WS_URL"
echo ""

# Temporarily move .env to prevent sensitive keys from being embedded
# Bun automatically loads .env files, which would embed secrets in the build
# Only move for remote environments (dev/uat/production), keep for local
ENV_BACKUP=""
if [ "$ENVIRONMENT" != "local" ] && [ -f .env ]; then
  ENV_BACKUP=".env.backup.$$"
  mv .env "$ENV_BACKUP"
  echo "🔒 Temporarily moved .env to prevent secrets from being embedded"
  echo "   (PostHog keys should be set from CI/CD secrets for $ENVIRONMENT builds)"
fi

# Clean previous build
echo "🧹 Cleaning previous build..."
rm -rf out/

# Build native audio binary (must exist before `make` since forge.config.ts
# references it in extraResource)
echo "🔧 Building native audio binary..."
cd native/CollabuteAudio
swift build -c release
cd ../..

# Build the app + create DMG and ZIP in one step
# Electron Forge handles: packaging, bundling extraResource (native binary),
# code signing (only when APPLE_ID/APPLE_PASSWORD/APPLE_TEAM_ID are set),
# and creating DMG/ZIP distributables
echo "🔨 Building app and creating distributables..."
bun run make

# Rename output files with environment suffix
DMG_FILE=$(find out/make -name "*.dmg" -type f | head -n 1)
ZIP_FILE=$(find out/make -name "*.zip" -type f | head -n 1)

if [ -n "$DMG_FILE" ]; then
  DMG_DIR=$(dirname "$DMG_FILE")
  NEW_DMG_NAME="Collabute-macOS-arm64-${BUILD_SUFFIX}.dmg"
  mv "$DMG_FILE" "$DMG_DIR/$NEW_DMG_NAME"
  echo "✅ DMG created: $DMG_DIR/$NEW_DMG_NAME"
  ls -lh "$DMG_DIR/$NEW_DMG_NAME"
fi

if [ -n "$ZIP_FILE" ]; then
  ZIP_DIR=$(dirname "$ZIP_FILE")
  NEW_ZIP_NAME="Collabute-macOS-arm64-${BUILD_SUFFIX}.zip"
  mv "$ZIP_FILE" "$ZIP_DIR/$NEW_ZIP_NAME"
  echo "✅ ZIP created: $ZIP_DIR/$NEW_ZIP_NAME"
  ls -lh "$ZIP_DIR/$NEW_ZIP_NAME"
fi

echo ""
echo "✅ Build complete!"
echo ""
echo "ℹ️  Note: Recipients may need to run the following after mounting/extracting:"
echo "   xattr -cr Collabute.app"
echo "   Then right-click → Open (first time only)"
