#!/usr/bin/env bash
# Compiles the Liquid Glass app icon (assets/icons/AppIcon.icon, made in the
# Icon Composer format) into the asset catalog the macOS app ships with.
#
# The catalog is committed so release builds don't need Xcode 26 on CI.
# Re-run this after changing anything in AppIcon.icon. Needs Xcode 26+.
#
# The layers themselves come from public/logo.png via
# scripts/brand/build-app-icon-layers.py (Python 3 with Pillow and numpy).
set -euo pipefail
cd "$(dirname "$0")/../.."

out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT

root="$(pwd)"
xcrun actool "$root/assets/icons/AppIcon.icon" \
  --compile "$out" \
  --app-icon AppIcon \
  --enable-on-demand-resources NO \
  --development-region en \
  --target-device mac \
  --platform macosx \
  --minimum-deployment-target 11.0 \
  --output-partial-info-plist "$out/partial.plist" >/dev/null

cp "$out/Assets.car" "$root/assets/icons/mac/Assets.car"
echo "Wrote assets/icons/mac/Assets.car"
