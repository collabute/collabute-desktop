#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$SCRIPT_DIR/CollabuteAudio"
WHISPER_DIR="$SCRIPT_DIR/whisper-cpp"
OUTPUT_DIR="$SCRIPT_DIR/../resources/bin"
MODELS_DIR="$SCRIPT_DIR/../resources/models"
HELPER_APP_DIR="$SCRIPT_DIR/../resources/helpers/CollabuteSpeechHelper.app"
HELPER_CONTENTS_DIR="$HELPER_APP_DIR/Contents"
HELPER_MACOS_DIR="$HELPER_CONTENTS_DIR/MacOS"
HELPER_RESOURCES_DIR="$HELPER_CONTENTS_DIR/Resources/models"
SPEECH_HELPER_BUNDLE_ID="${COLLABUTE_SPEECH_HELPER_BUNDLE_ID:-com.collabute.desktop.speech-helper}"

mkdir -p "$OUTPUT_DIR"
mkdir -p "$MODELS_DIR"
mkdir -p "$HELPER_MACOS_DIR"
mkdir -p "$HELPER_RESOURCES_DIR"

# --- Build whisper.cpp if needed ---
if [ ! -f "$WHISPER_DIR/build/src/libwhisper.a" ]; then
    echo "Building whisper.cpp..."
    mkdir -p "$WHISPER_DIR/build"
    cd "$WHISPER_DIR/build"
    cmake .. -DCMAKE_BUILD_TYPE=Release -DGGML_METAL=ON -DGGML_BLAS=OFF -DBUILD_SHARED_LIBS=OFF -DWHISPER_BUILD_EXAMPLES=OFF -DWHISPER_BUILD_TESTS=OFF -DCMAKE_OSX_DEPLOYMENT_TARGET=13.0
    cmake --build . --config Release -j
fi

# --- Download whisper base.en model if needed ---
MODEL_FILE="$MODELS_DIR/ggml-base.en.bin"
if [ ! -f "$MODEL_FILE" ]; then
    echo "Downloading whisper base.en model..."
    curl -L -o "$MODEL_FILE" "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin"
fi

# --- Build CollabuteAudio ---
echo "Building CollabuteAudio..."
cd "$PROJECT_DIR"

swift build -c release

BINARY_PATH="$(swift build -c release --show-bin-path)/collabute-audio"

cp "$BINARY_PATH" "$OUTPUT_DIR/collabute-audio"
cp "$BINARY_PATH" "$HELPER_MACOS_DIR/collabute-audio"

chmod +x "$OUTPUT_DIR/collabute-audio"
chmod +x "$HELPER_MACOS_DIR/collabute-audio"

# Copy Metal shader resource for whisper.cpp GPU inference
METAL_SOURCE="$WHISPER_DIR/ggml/src/ggml-metal/ggml-metal.metal"
if [ -f "$METAL_SOURCE" ]; then
    cp "$METAL_SOURCE" "$MODELS_DIR/ggml-metal.metal"
fi

# Copy model and Metal shader into helper app bundle
cp "$MODEL_FILE" "$HELPER_RESOURCES_DIR/ggml-base.en.bin"
if [ -f "$MODELS_DIR/ggml-metal.metal" ]; then
    cp "$MODELS_DIR/ggml-metal.metal" "$HELPER_RESOURCES_DIR/ggml-metal.metal"
fi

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
  <string>Collabute needs microphone access for local dictation.</string>
</dict>
</plist>
EOF

echo "Build complete: $OUTPUT_DIR/collabute-audio"
echo "Speech helper app prepared: $HELPER_APP_DIR"
echo "Whisper model: $MODEL_FILE"