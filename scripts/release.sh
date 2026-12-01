#!/bin/bash

# Release script for Collabute Desktop
# Usage: ./scripts/release.sh [patch|minor|major|skip] [environment]
#
# Examples:
#   ./scripts/release.sh patch production # 2026.1.0 → 2026.1.1
#   ./scripts/release.sh minor production # 2026.1.0 → 2026.2.0
#   ./scripts/release.sh major production # 2026.1.0 → 2027.0.0
#   ./scripts/release.sh skip production  # package/upload current or RELEASE_VERSION
#   The environment is required, so a bare run never publishes a PROD release.

set -e

BUMP_TYPE=${1:-patch}
ENVIRONMENT=${2:-}
if [ -z "$ENVIRONMENT" ]; then
  echo "Usage: ./scripts/release.sh [patch|minor|major|skip] <production|local>" >&2
  exit 1
fi

# Validate bump type
if [[ ! "$BUMP_TYPE" =~ ^(patch|minor|major|skip)$ ]]; then
  echo "❌ Invalid bump type: $BUMP_TYPE"
  echo "Valid options: patch, minor, major, skip"
  exit 1
fi

# Get current version
CURRENT_VERSION=$(bun -e "console.log(require('./package.json').version)")
echo "📦 Current version: $CURRENT_VERSION"

if [ -n "${RELEASE_VERSION:-}" ]; then
  NEW_VERSION="$RELEASE_VERSION"
elif [ "$BUMP_TYPE" = "skip" ]; then
  NEW_VERSION="$CURRENT_VERSION"
else
  # Parse version components
  IFS='.' read -r MAJOR MINOR PATCH <<< "$CURRENT_VERSION"

  # Bump version based on type
  case $BUMP_TYPE in
    patch)
      NEW_VERSION="$MAJOR.$MINOR.$((PATCH + 1))"
      ;;
    minor)
      NEW_VERSION="$MAJOR.$((MINOR + 1)).0"
      ;;
    major)
      NEW_VERSION="$((MAJOR + 1)).0.0"
      ;;
  esac
fi

echo "🚀 Releasing version: $NEW_VERSION"

# Update package.json
bun -e "
const fs = require('fs');
const pkg = JSON.parse(fs.readFileSync('./package.json', 'utf8'));
pkg.version = '$NEW_VERSION';
fs.writeFileSync('./package.json', JSON.stringify(pkg, null, 2) + '\n');
"

echo "✅ Updated package.json to $NEW_VERSION"

# Build the app
echo ""
echo "🔨 Building for $ENVIRONMENT..."
./build-with-env.sh "$ENVIRONMENT" skip

# Upload to Vercel Blob
echo ""
echo "📤 Uploading to Vercel Blob..."
./scripts/upload-release.sh "$ENVIRONMENT"

# Show summary
echo ""
echo "═══════════════════════════════════════════════════════════"
echo "✅ Release $NEW_VERSION complete!"
echo "═══════════════════════════════════════════════════════════"
echo ""
echo "Users running the app will be notified of the update."
echo ""
echo "Optional: Create a git tag for this release:"
echo "  git add package.json"
echo "  git commit -m \"Release v$NEW_VERSION\""
echo "  git tag v$NEW_VERSION"
echo "  git push origin main --tags"
