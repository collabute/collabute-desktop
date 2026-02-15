#!/bin/bash

# Upload release files to Cloudflare R2
# Prerequisites:
#   - AWS CLI installed: brew install awscli
#   - R2 credentials configured (see below)
#
# Configuration:
#   Set these environment variables or create a .env.release file:
#     R2_ACCOUNT_ID=your_account_id
#     R2_ACCESS_KEY_ID=your_access_key
#     R2_SECRET_ACCESS_KEY=your_secret_key
#     R2_BUCKET_NAME=collabute-releases
#
# Usage:
#   ./scripts/upload-release.sh

set -e

# Load environment from .env.release if exists
if [ -f .env.release ]; then
  export $(grep -v '^#' .env.release | xargs)
fi

# Validate required environment variables
if [ -z "$R2_ACCOUNT_ID" ] || [ -z "$R2_ACCESS_KEY_ID" ] || [ -z "$R2_SECRET_ACCESS_KEY" ] || [ -z "$R2_BUCKET_NAME" ]; then
  echo "❌ Missing required environment variables."
  echo ""
  echo "Please set the following (or create .env.release):"
  echo "  R2_ACCOUNT_ID=your_account_id"
  echo "  R2_ACCESS_KEY_ID=your_access_key"
  echo "  R2_SECRET_ACCESS_KEY=your_secret_key"
  echo "  R2_BUCKET_NAME=collabute-releases"
  exit 1
fi

R2_ENDPOINT="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"

# Configure AWS CLI for R2
export AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID"
export AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
export AWS_DEFAULT_REGION="auto"

# Find the latest build files
LATEST_MAC_YML="out/make/latest-mac.yml"
ZIP_FILE=$(find out/make/zip -name "*.zip" -type f 2>/dev/null | head -n 1)
DMG_FILE=$(find out/make -maxdepth 1 -name "*.dmg" -type f 2>/dev/null | head -n 1)

if [ ! -f "$LATEST_MAC_YML" ]; then
  echo "❌ latest-mac.yml not found. Run ./build-with-env.sh first."
  exit 1
fi

if [ -z "$ZIP_FILE" ]; then
  echo "❌ ZIP file not found. Run ./build-with-env.sh first."
  exit 1
fi

echo "📤 Uploading release files to Cloudflare R2..."
echo "   Bucket: $R2_BUCKET_NAME"
echo ""

# Upload latest-mac.yml (critical for updates)
echo "📄 Uploading latest-mac.yml..."
aws s3 cp "$LATEST_MAC_YML" "s3://${R2_BUCKET_NAME}/latest-mac.yml" \
  --endpoint-url "$R2_ENDPOINT" \
  --content-type "text/yaml"

# Upload ZIP file (the actual update)
ZIP_FILENAME=$(basename "$ZIP_FILE")
echo "📦 Uploading $ZIP_FILENAME..."
aws s3 cp "$ZIP_FILE" "s3://${R2_BUCKET_NAME}/${ZIP_FILENAME}" \
  --endpoint-url "$R2_ENDPOINT" \
  --content-type "application/zip"

# Upload DMG file (for manual downloads)
if [ -n "$DMG_FILE" ] && [ -f "$DMG_FILE" ]; then
  DMG_FILENAME=$(basename "$DMG_FILE")
  echo "💿 Uploading $DMG_FILENAME..."
  aws s3 cp "$DMG_FILE" "s3://${R2_BUCKET_NAME}/${DMG_FILENAME}" \
    --endpoint-url "$R2_ENDPOINT" \
    --content-type "application/x-apple-diskimage"
fi

echo ""
echo "✅ Upload complete!"
echo ""
echo "📋 Uploaded files:"
aws s3 ls "s3://${R2_BUCKET_NAME}/" --endpoint-url "$R2_ENDPOINT"
echo ""
echo "🔗 Public URLs (if bucket is public):"
echo "   https://pub-XXXXX.r2.dev/latest-mac.yml"
echo "   https://pub-XXXXX.r2.dev/${ZIP_FILENAME}"
if [ -n "$DMG_FILENAME" ]; then
  echo "   https://pub-XXXXX.r2.dev/${DMG_FILENAME}"
fi
