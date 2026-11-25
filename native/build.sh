#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$SCRIPT_DIR/CollabuteAudio"
OUTPUT_DIR="$SCRIPT_DIR/../resources/bin"
HELPER_APP_DIR="$SCRIPT_DIR/../resources/helpers/CollabuteSpeechHelper.app"
HELPER_CONTENTS_DIR="$HELPER_APP_DIR/Contents"
HELPER_MACOS_DIR="$HELPER_CONTENTS_DIR/MacOS"
SPEECH_HELPER_BUNDLE_ID="${COLLABUTE_SPEECH_HELPER_BUNDLE_ID:-com.collabute.desktop.speech-helper}"

mkdir -p "$OUTPUT_DIR"
mkdir -p "$HELPER_MACOS_DIR"

echo "Building CollabuteAudio..."
cd "$PROJECT_DIR"

swift build -c release

BINARY_PATH="$(swift build -c release --show-bin-path)/collabute-audio"

cp "$BINARY_PATH" "$OUTPUT_DIR/collabute-audio"
cp "$BINARY_PATH" "$HELPER_MACOS_DIR/collabute-audio"

chmod +x "$OUTPUT_DIR/collabute-audio"
chmod +x "$HELPER_MACOS_DIR/collabute-audio"

cat > "$HELPER_CONTENTS_DIR/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>en</string>
  <key>CFBundleExecutable</key>
  <string>collabute-audio</string>
  <key>CFBundleIdentifier</key>
  <string>${SPEECH_HELPER_BUNDLE_ID}</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>CollabuteSpeechHelper</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0</string>
  <key>CFBundleVersion</key>
  <string>1</string>
  <key>LSUIElement</key>
  <true/>
  <key>NSMicrophoneUsageDescription</key>
  <string>Collabute needs microphone access for meeting capture.</string>
</dict>
</plist>
EOF

echo "Build complete: $OUTPUT_DIR/collabute-audio"
echo "Speech helper app prepared: $HELPER_APP_DIR"

SPEAKERS_BINARY_PATH="$(swift build -c release --show-bin-path)/collabute-speakers"
cp "$SPEAKERS_BINARY_PATH" "$OUTPUT_DIR/collabute-speakers"
chmod +x "$OUTPUT_DIR/collabute-speakers"
echo "Build complete: $OUTPUT_DIR/collabute-speakers"

echo "Building CollabuteNotch..."
cd "$SCRIPT_DIR/CollabuteNotch"
swift build -c release
NOTCH_BINARY="$(swift build -c release --show-bin-path)/collabute-notch"
cp "$NOTCH_BINARY" "$OUTPUT_DIR/collabute-notch"
chmod +x "$OUTPUT_DIR/collabute-notch"
echo "Build complete: $OUTPUT_DIR/collabute-notch"
