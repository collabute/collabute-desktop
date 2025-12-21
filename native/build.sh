#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$SCRIPT_DIR/CollabuteAudio"
OUTPUT_DIR="$SCRIPT_DIR/../resources/bin"

mkdir -p "$OUTPUT_DIR"

echo "Building CollabuteAudio..."
cd "$PROJECT_DIR"

swift build -c release

BINARY_PATH="$(swift build -c release --show-bin-path)/collabute-audio"

cp "$BINARY_PATH" "$OUTPUT_DIR/collabute-audio"

chmod +x "$OUTPUT_DIR/collabute-audio"

echo "Build complete: $OUTPUT_DIR/collabute-audio"
