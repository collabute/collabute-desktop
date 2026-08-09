#!/usr/bin/env bash
# Import the Developer ID certificate from MAC_CSC_LINK into a build keychain.
# Mirrors .github/workflows/release.yml so local Forge signing can discover identity.

set -euo pipefail

if [[ "$(uname -s)" != "Darwin" ]]; then
  exit 0
fi

if [[ -z "${MAC_CSC_LINK:-}" ]]; then
  echo "MAC_CSC_LINK is not set; skipping macOS signing certificate install."
  exit 0
fi

cert_password="${MAC_CSC_KEY_PASSWORD:-${MAC_CSC_PASSWORD:-}}"
if [[ -z "$cert_password" ]]; then
  echo "MAC_CSC_KEY_PASSWORD (or MAC_CSC_PASSWORD) is required when MAC_CSC_LINK is set." >&2
  exit 1
fi

cert_path="${COLLABUTE_SIGNING_CERT_PATH:-${TMPDIR:-/tmp}/collabute-macos-signing.p12}"
keychain_path="${COLLABUTE_BUILD_KEYCHAIN:-$HOME/Library/Keychains/collabute-build.keychain-db}"
keychain_password="${COLLABUTE_BUILD_KEYCHAIN_PASSWORD:-collabute-local-build}"

if [[ "$MAC_CSC_LINK" == file://* ]]; then
  cp "${MAC_CSC_LINK#file://}" "$cert_path"
elif [[ -f "$MAC_CSC_LINK" ]]; then
  cp "$MAC_CSC_LINK" "$cert_path"
else
  if ! printf '%s' "$MAC_CSC_LINK" | base64 --decode > "$cert_path" 2>/dev/null; then
    printf '%s' "$MAC_CSC_LINK" | base64 -D > "$cert_path"
  fi
fi

if [[ ! -s "$cert_path" ]]; then
  echo "Failed to materialize macOS signing certificate from MAC_CSC_LINK." >&2
  exit 1
fi

if [[ -f "$keychain_path" ]]; then
  security delete-keychain "$keychain_path" >/dev/null 2>&1 || true
fi

security create-keychain -p "$keychain_password" "$keychain_path"

security set-keychain-settings -lut 21600 "$keychain_path"
security unlock-keychain -p "$keychain_password" "$keychain_path"
security import "$cert_path" -k "$keychain_path" -P "$cert_password" -T /usr/bin/codesign -T /usr/bin/security
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$keychain_password" "$keychain_path"

login_keychain="$HOME/Library/Keychains/login.keychain-db"
if [[ -f "$login_keychain" ]]; then
  security list-keychains -s "$login_keychain" "$keychain_path"
else
  security list-keychains -s "$keychain_path"
fi

echo "Installed macOS signing certificate into $keychain_path"
security find-identity -v -p codesigning "$keychain_path" | head -5
