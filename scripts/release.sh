#!/bin/bash

# Release script for Collabute Desktop
# Usage: ./scripts/release.sh [patch|minor|major] [environment]
#
# Examples:
#   ./scripts/release.sh patch dev      # 2026.1.0 → 2026.1.1
#   ./scripts/release.sh minor dev      # 2026.1.0 → 2026.2.0
#   ./scripts/release.sh major dev      # 2026.1.0 → 2027.0.0
#   ./scripts/release.sh                # defaults to patch + dev

set -e

BUMP_TYPE=${1:-patch}
ENVIRONMENT=${2:-dev}

# Validate bump type
if [[ ! "$BUMP_TYPE" =~ ^(patch|minor|major)$ ]]; then
  echo "❌ Invalid bump type: $BUMP_TYPE"
  echo "Valid options: patch, minor, major"
  exit 1
fi

# Get current version
CURRENT_VERSION=$(node -p "require('./package.json').version")
echo "📦 Current version: $CURRENT_VERSION"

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

echo "🚀 Bumping to: $NEW_VERSION"

# Update package.json
node -e "
const fs = require('fs');
const pkg = JSON.parse(fs.readFileSync('./package.json', 'utf8'));
pkg.version = '$NEW_VERSION';
fs.writeFileSync('./package.json', JSON.stringify(pkg, null, 2) + '\n');
"

echo "✅ Updated package.json to $NEW_VERSION"

# Build the app
echo ""
echo "🔨 Building for $ENVIRONMENT..."
./build-with-env.sh "$ENVIRONMENT"

# Upload to R2
echo ""
echo "📤 Uploading to R2..."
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
