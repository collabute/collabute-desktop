#!/bin/bash

# Build script for Collabute Desktop with environment variables
# Usage: ./build-with-env.sh <environment>
#   environment: uat, production, or local (default: local)

set -e

ENVIRONMENT=${1:-local}

echo "🚀 Building Collabute Desktop for: $ENVIRONMENT"

# Set environment variables based on environment
case $ENVIRONMENT in
  uat)
    export COLLABUTE_API_URL="https://collabute-gateway-uat.up.railway.app"
    export COLLABUTE_WS_URL="https://collabute-meeting-service-uat.up.railway.app"
    ZIP_SUFFIX="UAT"
    ;;
  production)
    export COLLABUTE_API_URL="https://api.collabute.com"
    export COLLABUTE_WS_URL="https://ws.collabute.com"
    ZIP_SUFFIX="Production"
    ;;
  local)
    export COLLABUTE_API_URL="http://localhost:8080"
    export COLLABUTE_WS_URL="http://localhost:3001"
    ZIP_SUFFIX="Local"
    ;;
  *)
    echo "❌ Invalid environment: $ENVIRONMENT"
    echo "Valid options: uat, production, local"
    exit 1
    ;;
esac

echo "📝 Configuration:"
echo "   API URL: $COLLABUTE_API_URL"
echo "   WS URL:  $COLLABUTE_WS_URL"
echo ""

# Clean previous build
echo "🧹 Cleaning previous build..."
rm -rf out/

# Build native audio binary
echo "🔧 Building native audio binary..."
cd native/CollabuteAudio
swift build -c release
cd ../..

# Build the app
echo "🔨 Building app..."
bun run package

# Copy native audio binary to the app bundle
echo "📦 Copying native audio binary..."
mkdir -p "out/Collabute-darwin-arm64/Collabute.app/Contents/Resources/bin"
cp "native/CollabuteAudio/.build/release/collabute-audio" "out/Collabute-darwin-arm64/Collabute.app/Contents/Resources/bin/"
chmod +x "out/Collabute-darwin-arm64/Collabute.app/Contents/Resources/bin/collabute-audio"

# Ad-hoc sign the app (required for macOS to run it)
echo "🔏 Signing the app..."
codesign --sign - --force --deep "out/Collabute-darwin-arm64/Collabute.app"

# Remove quarantine attributes
echo "🧹 Removing quarantine attributes..."
xattr -cr "out/Collabute-darwin-arm64/Collabute.app"

# Create ZIP
echo "📦 Creating ZIP archive..."
cd out/Collabute-darwin-arm64
zip -r -q "../Collabute-macOS-arm64-${ZIP_SUFFIX}.zip" Collabute.app
cd ../..

echo "✅ Build complete!"
echo "📦 Package: out/Collabute-macOS-arm64-${ZIP_SUFFIX}.zip"
ls -lh "out/Collabute-macOS-arm64-${ZIP_SUFFIX}.zip"
echo ""
echo "ℹ️  Note: Recipients may need to run the following after extracting:"
echo "   xattr -cr Collabute.app"
echo "   Then right-click → Open (first time only)"
