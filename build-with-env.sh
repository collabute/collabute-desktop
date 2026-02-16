#!/bin/bash

# Build script for Collabute Desktop with environment variables
# Usage: ./build-with-env.sh <environment>
#   environment: dev, uat, production, or local (default: local)
#   environment: dev, uat, production, or local (default: local)

set -e

# Load release configuration (R2 credentials, update URL)
if [ -f .env.release ]; then
  export $(grep -v '^#' .env.release | xargs)
  echo "📦 Loaded .env.release configuration"
fi

# Function to restore .env on exit (success or failure)
restore_env() {
  if [ -n "$ENV_BACKUP" ] && [ -f "$ENV_BACKUP" ]; then
    mv "$ENV_BACKUP" .env
    echo "🔓 Restored .env file"
  fi
}
trap restore_env EXIT

# Load release configuration (R2 credentials, update URL)
if [ -f .env.release ]; then
  export $(grep -v '^#' .env.release | xargs)
  echo "📦 Loaded .env.release configuration"
fi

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
    export COLLABUTE_UPDATE_URL="${COLLABUTE_UPDATE_URL:-}"
    export VITE_API_URL="$COLLABUTE_API_URL"
    export VITE_POSTHOG_API_KEY="${VITE_POSTHOG_API_KEY:-phc_vwVfxLQmovEAV2b6HqVomFrLb57Oz2m4Sp9GdQM3zMw}"
    export VITE_POSTHOG_HOST="${VITE_POSTHOG_HOST:-https://us.i.posthog.com}"
    BUILD_SUFFIX="Dev"
    ;;
  dev)
    export COLLABUTE_API_URL="https://collabute-gateway-dev.up.railway.app"
    export COLLABUTE_WS_URL="https://collabute-meeting-service-dev.up.railway.app"
    export COLLABUTE_UPDATE_URL="${COLLABUTE_UPDATE_URL:-}"
    export VITE_API_URL="$COLLABUTE_API_URL"
    export VITE_POSTHOG_API_KEY="${VITE_POSTHOG_API_KEY:-phc_vwVfxLQmovEAV2b6HqVomFrLb57Oz2m4Sp9GdQM3zMw}"
    export VITE_POSTHOG_HOST="${VITE_POSTHOG_HOST:-https://us.i.posthog.com}"
    BUILD_SUFFIX="Dev"
    ;;
  uat)
    export COLLABUTE_API_URL="https://collabute-gateway-uat.up.railway.app"
    export COLLABUTE_WS_URL="https://collabute-meeting-service-uat.up.railway.app"
    export VITE_API_URL="$COLLABUTE_API_URL"
    export VITE_POSTHOG_API_KEY="${VITE_POSTHOG_API_KEY:-phc_vwVfxLQmovEAV2b6HqVomFrLb57Oz2m4Sp9GdQM3zMw}"
    export VITE_POSTHOG_HOST="${VITE_POSTHOG_HOST:-https://us.i.posthog.com}"
    BUILD_SUFFIX="UAT"
    export VITE_API_URL="$COLLABUTE_API_URL"
    export VITE_POSTHOG_API_KEY="${VITE_POSTHOG_API_KEY:-phc_vwVfxLQmovEAV2b6HqVomFrLb57Oz2m4Sp9GdQM3zMw}"
    export VITE_POSTHOG_HOST="${VITE_POSTHOG_HOST:-https://us.i.posthog.com}"
    BUILD_SUFFIX="UAT"
    ;;
  production)
    export COLLABUTE_API_URL="https://api.collabute.com"
    export COLLABUTE_WS_URL="https://collabute-meeting-service-prod.up.railway.app"
    export COLLABUTE_UPDATE_URL="${COLLABUTE_UPDATE_URL:-https://releases.collabute.com}"
    export VITE_API_URL="$COLLABUTE_API_URL"
    export VITE_POSTHOG_API_KEY="${VITE_POSTHOG_API_KEY:-phc_vwVfxLQmovEAV2b6HqVomFrLb57Oz2m4Sp9GdQM3zMw}"
    export VITE_POSTHOG_HOST="${VITE_POSTHOG_HOST:-https://us.i.posthog.com}"
    BUILD_SUFFIX="Production"
    export COLLABUTE_UPDATE_URL="${COLLABUTE_UPDATE_URL:-https://releases.collabute.com}"
    export VITE_API_URL="$COLLABUTE_API_URL"
    export VITE_POSTHOG_API_KEY="${VITE_POSTHOG_API_KEY:-phc_vwVfxLQmovEAV2b6HqVomFrLb57Oz2m4Sp9GdQM3zMw}"
    export VITE_POSTHOG_HOST="${VITE_POSTHOG_HOST:-https://us.i.posthog.com}"
    BUILD_SUFFIX="Production"
    ;;
  local)
    export COLLABUTE_API_URL="http://localhost:8080"
    export COLLABUTE_WS_URL="http://localhost:3001"
    export VITE_API_URL="$COLLABUTE_API_URL"
    export VITE_POSTHOG_API_KEY="${VITE_POSTHOG_API_KEY:-phc_vwVfxLQmovEAV2b6HqVomFrLb57Oz2m4Sp9GdQM3zMw}"
    export VITE_POSTHOG_HOST="${VITE_POSTHOG_HOST:-https://us.i.posthog.com}"
    BUILD_SUFFIX="Local"
    export VITE_API_URL="$COLLABUTE_API_URL"
    export VITE_POSTHOG_API_KEY="${VITE_POSTHOG_API_KEY:-phc_vwVfxLQmovEAV2b6HqVomFrLb57Oz2m4Sp9GdQM3zMw}"
    export VITE_POSTHOG_HOST="${VITE_POSTHOG_HOST:-https://us.i.posthog.com}"
    BUILD_SUFFIX="Local"
    ;;
  *)
    echo "❌ Invalid environment: $ENVIRONMENT"
    echo "Valid options: dev, uat, production, local"
    echo "Valid options: dev, uat, production, local"
    exit 1
    ;;
esac

echo "📝 Configuration:"
echo "   API URL: $COLLABUTE_API_URL"
echo "   WS URL:  $COLLABUTE_WS_URL"
echo "   Update URL: ${COLLABUTE_UPDATE_URL:-not configured}"
echo "   PostHog: ${VITE_POSTHOG_HOST:-disabled} (key ${VITE_POSTHOG_API_KEY:+set})"
echo "   Update URL: ${COLLABUTE_UPDATE_URL:-not configured}"
echo "   PostHog: ${VITE_POSTHOG_HOST:-disabled} (key ${VITE_POSTHOG_API_KEY:+set})"
echo ""

# Install dependencies
echo "📦 Installing dependencies..."
bun install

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
# Build native audio binary (must exist before `make` since forge.config.ts
# references it in extraResource)
echo "🔧 Building native audio binary..."
cd native/CollabuteAudio
swift build -c release
cd ../..

# Build process depends on whether we have Apple credentials
if [ -n "$APPLE_ID" ] && [ -n "$APPLE_PASSWORD" ] && [ -n "$APPLE_TEAM_ID" ]; then
  # Production build: Use forge make which handles signing and DMG creation
  echo "🔨 Building and signing app with Apple credentials..."
  bun run make
else
  # Development build: Package, sign with entitlements, then create DMG
  echo "🔨 Packaging app..."
  bun run package
  
  echo "🔏 Signing app with entitlements for development..."
  # Sign the app with entitlements so microphone/screen permissions work
  # Sign components in correct order (frameworks/helpers first, then main app)
  APP_PATH="out/Collabute-darwin-arm64/Collabute.app"
  if [ -d "$APP_PATH" ]; then
    # Sign frameworks and helpers first
    find "$APP_PATH/Contents/Frameworks" -type f -name "*.dylib" -exec codesign --force --sign - {} \; 2>/dev/null || true
    find "$APP_PATH/Contents/Frameworks" -type d -name "*.framework" -exec codesign --force --sign - {} \; 2>/dev/null || true
    find "$APP_PATH/Contents/Frameworks" -type d -name "*.app" -exec codesign --force --sign - {} \; 2>/dev/null || true
    
    # Sign the main app with entitlements
    codesign --force --sign - \
      --entitlements ./entitlements.mac.plist \
      "$APP_PATH" 2>&1
    
    if [ $? -eq 0 ]; then
      echo "✅ App signed with entitlements"
      # Verify the signature
      codesign -dv "$APP_PATH" 2>&1 | head -5
    else
      echo "⚠️  Signing failed - continuing without signing"
    fi
  fi
  
  echo "📦 Creating DMG..."
  mkdir -p out/make
  DMG_NAME="Collabute-macOS-arm64-${BUILD_SUFFIX}.dmg"
  
  # Create a temporary folder for DMG contents with Applications symlink
  DMG_STAGING="out/dmg-staging"
  rm -rf "$DMG_STAGING"
  mkdir -p "$DMG_STAGING"
  
  # Copy the app and create Applications symlink
  cp -R "out/Collabute-darwin-arm64/Collabute.app" "$DMG_STAGING/"
  ln -s /Applications "$DMG_STAGING/Applications"
  
  # Create DMG from staging folder
  hdiutil create -volname "Collabute" -srcfolder "$DMG_STAGING" \
    -ov -format UDZO "out/make/${DMG_NAME}"
  
  # Clean up staging
  rm -rf "$DMG_STAGING"
  
  # Also create ZIP
  echo "📦 Creating ZIP..."
  mkdir -p "out/make/zip/darwin/arm64"
  ZIP_NAME="Collabute-macOS-arm64-${BUILD_SUFFIX}.zip"
  cd out/Collabute-darwin-arm64
  zip -r -y "../make/zip/darwin/arm64/${ZIP_NAME}" Collabute.app
  cd ../..
fi

# For production builds (forge make), rename the output files
# Dev builds already have correct names from manual creation above
if [ -n "$APPLE_ID" ] && [ -n "$APPLE_PASSWORD" ] && [ -n "$APPLE_TEAM_ID" ]; then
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
else
  # Show the dev build output
  echo "✅ DMG created: out/make/Collabute-macOS-arm64-${BUILD_SUFFIX}.dmg"
  ls -lh "out/make/Collabute-macOS-arm64-${BUILD_SUFFIX}.dmg" 2>/dev/null || true
  echo "✅ ZIP created: out/make/zip/darwin/arm64/Collabute-macOS-arm64-${BUILD_SUFFIX}.zip"
  ls -lh "out/make/zip/darwin/arm64/Collabute-macOS-arm64-${BUILD_SUFFIX}.zip" 2>/dev/null || true
fi

# Generate latest-mac.yml for auto-updates
echo "📝 Generating latest-mac.yml for auto-updates..."
VERSION=$(node -p "require('./package.json').version")
ZIP_PATH="out/make/zip/darwin/arm64/Collabute-macOS-arm64-${BUILD_SUFFIX}.zip"

if [ -f "$ZIP_PATH" ]; then
  ZIP_SIZE=$(stat -f%z "$ZIP_PATH" 2>/dev/null || stat -c%s "$ZIP_PATH" 2>/dev/null)
  ZIP_SHA512=$(shasum -a 512 "$ZIP_PATH" | cut -d ' ' -f 1)
  
  cat > "out/make/latest-mac.yml" << EOF
version: ${VERSION}
files:
  - url: Collabute-macOS-arm64-${BUILD_SUFFIX}.zip
    sha512: ${ZIP_SHA512}
    size: ${ZIP_SIZE}
path: Collabute-macOS-arm64-${BUILD_SUFFIX}.zip
sha512: ${ZIP_SHA512}
releaseDate: $(date -u +"%Y-%m-%dT%H:%M:%S.000Z")
EOF
  
  echo "✅ Generated out/make/latest-mac.yml"
  cat out/make/latest-mac.yml
else
  echo "⚠️  ZIP file not found, skipping latest-mac.yml generation"
fi

echo ""
# Build process depends on whether we have Apple credentials
if [ -n "$APPLE_ID" ] && [ -n "$APPLE_PASSWORD" ] && [ -n "$APPLE_TEAM_ID" ]; then
  # Production build: Use forge make which handles signing and DMG creation
  echo "🔨 Building and signing app with Apple credentials..."
  bun run make
else
  # Development build: Package, sign with entitlements, then create DMG
  echo "🔨 Packaging app..."
  bun run package
  
  echo "🔏 Signing app with entitlements for development..."
  # Sign the app with entitlements so microphone/screen permissions work
  # Sign components in correct order (frameworks/helpers first, then main app)
  APP_PATH="out/Collabute-darwin-arm64/Collabute.app"
  if [ -d "$APP_PATH" ]; then
    # Sign frameworks and helpers first
    find "$APP_PATH/Contents/Frameworks" -type f -name "*.dylib" -exec codesign --force --sign - {} \; 2>/dev/null || true
    find "$APP_PATH/Contents/Frameworks" -type d -name "*.framework" -exec codesign --force --sign - {} \; 2>/dev/null || true
    find "$APP_PATH/Contents/Frameworks" -type d -name "*.app" -exec codesign --force --sign - {} \; 2>/dev/null || true
    
    # Sign the main app with entitlements
    codesign --force --sign - \
      --entitlements ./entitlements.mac.plist \
      "$APP_PATH" 2>&1
    
    if [ $? -eq 0 ]; then
      echo "✅ App signed with entitlements"
      # Verify the signature
      codesign -dv "$APP_PATH" 2>&1 | head -5
    else
      echo "⚠️  Signing failed - continuing without signing"
    fi
  fi
  
  echo "📦 Creating DMG..."
  mkdir -p out/make
  DMG_NAME="Collabute-macOS-arm64-${BUILD_SUFFIX}.dmg"
  
  # Create a temporary folder for DMG contents with Applications symlink
  DMG_STAGING="out/dmg-staging"
  rm -rf "$DMG_STAGING"
  mkdir -p "$DMG_STAGING"
  
  # Copy the app and create Applications symlink
  cp -R "out/Collabute-darwin-arm64/Collabute.app" "$DMG_STAGING/"
  ln -s /Applications "$DMG_STAGING/Applications"
  
  # Create DMG from staging folder
  hdiutil create -volname "Collabute" -srcfolder "$DMG_STAGING" \
    -ov -format UDZO "out/make/${DMG_NAME}"
  
  # Clean up staging
  rm -rf "$DMG_STAGING"
  
  # Also create ZIP
  echo "📦 Creating ZIP..."
  mkdir -p "out/make/zip/darwin/arm64"
  ZIP_NAME="Collabute-macOS-arm64-${BUILD_SUFFIX}.zip"
  cd out/Collabute-darwin-arm64
  zip -r -y "../make/zip/darwin/arm64/${ZIP_NAME}" Collabute.app
  cd ../..
fi

# For production builds (forge make), rename the output files
# Dev builds already have correct names from manual creation above
if [ -n "$APPLE_ID" ] && [ -n "$APPLE_PASSWORD" ] && [ -n "$APPLE_TEAM_ID" ]; then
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
else
  # Show the dev build output
  echo "✅ DMG created: out/make/Collabute-macOS-arm64-${BUILD_SUFFIX}.dmg"
  ls -lh "out/make/Collabute-macOS-arm64-${BUILD_SUFFIX}.dmg" 2>/dev/null || true
  echo "✅ ZIP created: out/make/zip/darwin/arm64/Collabute-macOS-arm64-${BUILD_SUFFIX}.zip"
  ls -lh "out/make/zip/darwin/arm64/Collabute-macOS-arm64-${BUILD_SUFFIX}.zip" 2>/dev/null || true
fi

# Generate latest-mac.yml for auto-updates
echo "📝 Generating latest-mac.yml for auto-updates..."
VERSION=$(node -p "require('./package.json').version")
ZIP_PATH="out/make/zip/darwin/arm64/Collabute-macOS-arm64-${BUILD_SUFFIX}.zip"

if [ -f "$ZIP_PATH" ]; then
  ZIP_SIZE=$(stat -f%z "$ZIP_PATH" 2>/dev/null || stat -c%s "$ZIP_PATH" 2>/dev/null)
  ZIP_SHA512=$(shasum -a 512 "$ZIP_PATH" | cut -d ' ' -f 1)
  
  cat > "out/make/latest-mac.yml" << EOF
version: ${VERSION}
files:
  - url: Collabute-macOS-arm64-${BUILD_SUFFIX}.zip
    sha512: ${ZIP_SHA512}
    size: ${ZIP_SIZE}
path: Collabute-macOS-arm64-${BUILD_SUFFIX}.zip
sha512: ${ZIP_SHA512}
releaseDate: $(date -u +"%Y-%m-%dT%H:%M:%S.000Z")
EOF
  
  echo "✅ Generated out/make/latest-mac.yml"
  cat out/make/latest-mac.yml
else
  echo "⚠️  ZIP file not found, skipping latest-mac.yml generation"
fi

echo ""
echo "✅ Build complete!"
echo ""
echo "📦 Files to upload to your release server (Cloudflare R2):"
echo "   1. out/make/zip/darwin/arm64/Collabute-macOS-arm64-${BUILD_SUFFIX}.zip"
echo "   2. out/make/latest-mac.yml"
echo "   3. out/make/Collabute-macOS-arm64-${BUILD_SUFFIX}.dmg (for manual downloads)"
echo ""
echo "📦 Files to upload to your release server (Cloudflare R2):"
echo "   1. out/make/zip/darwin/arm64/Collabute-macOS-arm64-${BUILD_SUFFIX}.zip"
echo "   2. out/make/latest-mac.yml"
echo "   3. out/make/Collabute-macOS-arm64-${BUILD_SUFFIX}.dmg (for manual downloads)"
echo ""
echo "ℹ️  Note: Recipients may need to run the following after mounting/extracting:"
echo "ℹ️  Note: Recipients may need to run the following after mounting/extracting:"
echo "   xattr -cr Collabute.app"
echo "   Then right-click → Open (first time only)"
