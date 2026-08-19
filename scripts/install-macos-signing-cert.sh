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

resolve_openssl() {
  local candidate
  for candidate in \
    /opt/homebrew/opt/openssl@3/bin/openssl \
    /usr/local/opt/openssl@3/bin/openssl \
    "$(command -v openssl || true)"; do
    if [[ -n "$candidate" && -x "$candidate" ]]; then
      printf '%s' "$candidate"
      return 0
    fi
  done
  return 1
}

# Apple's `security import` rejects OpenSSL 3 PKCS#12 (SHA-256 MAC + AES-256)
# and reports it as a wrong password. Re-export as legacy SHA-1/3DES.
convert_pkcs12_for_macos() {
  local src="$1"
  local dest="$2"
  local openssl_bin pem export_rc=0

  openssl_bin="$(resolve_openssl)" || {
    echo "openssl is required to convert a modern PKCS#12 for macOS import." >&2
    return 1
  }

  pem="$(mktemp "${TMPDIR:-/tmp}/collabute-signing.XXXXXX.pem")"
  export COLLABUTE_P12_PASS="$cert_password"
  if ! "$openssl_bin" pkcs12 -in "$src" -nodes -passin env:COLLABUTE_P12_PASS -out "$pem"; then
    unset COLLABUTE_P12_PASS
    rm -f "$pem"
    return 1
  fi

  if "$openssl_bin" pkcs12 -help 2>&1 | grep -q -- '-legacy'; then
    "$openssl_bin" pkcs12 -export -legacy -in "$pem" -passout env:COLLABUTE_P12_PASS -out "$dest" || export_rc=$?
  else
    "$openssl_bin" pkcs12 -export \
      -certpbe PBE-SHA1-3DES \
      -keypbe PBE-SHA1-3DES \
      -macalg sha1 \
      -in "$pem" \
      -passout env:COLLABUTE_P12_PASS \
      -out "$dest" || export_rc=$?
  fi

  unset COLLABUTE_P12_PASS
  rm -f "$pem"
  return "$export_rc"
}

import_pkcs12() {
  security import "$1" -k "$keychain_path" -P "$cert_password" -T /usr/bin/codesign -T /usr/bin/security
}

if [[ -f "$keychain_path" ]]; then
  security delete-keychain "$keychain_path" >/dev/null 2>&1 || true
fi

security create-keychain -p "$keychain_password" "$keychain_path"

security set-keychain-settings -lut 21600 "$keychain_path"
security unlock-keychain -p "$keychain_password" "$keychain_path"

if ! import_err="$(import_pkcs12 "$cert_path" 2>&1)"; then
  if [[ "$import_err" == *"MAC verification failed"* || "$import_err" == *"wrong password"* ]]; then
    echo "macOS rejected the PKCS#12 (modern AES/SHA-256). Converting to a legacy format Apple can import..."
    legacy_path="${cert_path}.legacy.p12"
    convert_pkcs12_for_macos "$cert_path" "$legacy_path"
    import_pkcs12 "$legacy_path"
    rm -f "$legacy_path"
  else
    echo "$import_err" >&2
    exit 1
  fi
fi

security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$keychain_password" "$keychain_path"

login_keychain="$HOME/Library/Keychains/login.keychain-db"
if [[ -f "$login_keychain" ]]; then
  security list-keychains -s "$login_keychain" "$keychain_path"
else
  security list-keychains -s "$keychain_path"
fi

echo "Installed macOS signing certificate into $keychain_path"
security find-identity -v -p codesigning "$keychain_path" | head -5
