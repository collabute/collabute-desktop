#!/bin/bash
# Upload release files to Vercel Blob
# Requires: BLOB_READ_WRITE_TOKEN in .env.release
# Usage: ./scripts/upload-release.sh [environment] [mode]
#   environment: dev, uat, production (default: production)
#   mode: all, artifacts-only, manifest-only (default: all)

set -e
cd "$(dirname "$0")/.."
bun run scripts/upload-release.ts "$@"
