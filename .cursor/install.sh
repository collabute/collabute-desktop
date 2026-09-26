#!/usr/bin/env bash
# Cloud Agent install: provision bun (the required package manager) and install
# dependencies. Idempotent — safe to run repeatedly and against cached state.
set -euo pipefail

cd "$(dirname "$0")/.."

# Install bun if the base image does not already provide it.
if ! command -v bun >/dev/null 2>&1; then
  export BUN_INSTALL="$HOME/.bun"
  curl -fsSL https://bun.sh/install | bash
fi

export BUN_INSTALL="$HOME/.bun"
export PATH="$BUN_INSTALL/bin:$PATH"

# Expose bun system-wide so every shell/terminal finds it regardless of profile.
if command -v sudo >/dev/null 2>&1 && [ ! -e /usr/local/bin/bun ]; then
  sudo ln -sf "$BUN_INSTALL/bin/bun" /usr/local/bin/bun || true
fi

bun install --frozen-lockfile
