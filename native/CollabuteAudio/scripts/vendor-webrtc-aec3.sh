#!/bin/bash
# Re-creates Sources/CollabuteAEC3/{webrtc,absl} from the upstream release
# tarballs. Only the files the echo canceller compiles against are copied,
# as listed in webrtc-aec3-files.txt (generated with `clang -MM` over the
# canceller's sources for arm64 and x86_64).
#
#   webrtc-audio-processing 1.3 (BSD-3-Clause, PulseAudio's standalone copy of
#   WebRTC's audio processing module, the AEC3 echo canceller Chrome uses)
#   abseil-cpp 20230125.1 (Apache-2.0, headers only; the pinned version that
#   webrtc-audio-processing 1.3's Meson wrap uses)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET_DIR="$SCRIPT_DIR/../Sources/CollabuteAEC3"
FILE_LIST="$SCRIPT_DIR/webrtc-aec3-files.txt"

WAP_VERSION=1.3
WAP_URL="https://freedesktop.org/software/pulseaudio/webrtc-audio-processing/webrtc-audio-processing-$WAP_VERSION.tar.xz"
WAP_SHA256=2365e93e778d7b61b5d6e02d21c47d97222e9c7deff9e1d0838ad6ec2e86f1b9
ABSL_VERSION=20230125.1
ABSL_URL="https://github.com/abseil/abseil-cpp/archive/refs/tags/$ABSL_VERSION.tar.gz"
ABSL_SHA256=81311c17599b3712069ded20cca09a62ab0bf2a89dfa16993786c8782b7ed145

WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/collabute-aec3.XXXXXX")"
trap 'rm -rf "$WORK_DIR"' EXIT

curl -fsSL --retry 3 -o "$WORK_DIR/wap.tar.xz" "$WAP_URL"
echo "$WAP_SHA256  $WORK_DIR/wap.tar.xz" | shasum -a 256 -c -
curl -fsSL --retry 3 -o "$WORK_DIR/absl.tar.gz" "$ABSL_URL"
echo "$ABSL_SHA256  $WORK_DIR/absl.tar.gz" | shasum -a 256 -c -
tar -xf "$WORK_DIR/wap.tar.xz" -C "$WORK_DIR"
tar -xzf "$WORK_DIR/absl.tar.gz" -C "$WORK_DIR"
WAP_DIR="$WORK_DIR/webrtc-audio-processing-$WAP_VERSION"
ABSL_DIR="$WORK_DIR/abseil-cpp-$ABSL_VERSION"

rm -rf "$TARGET_DIR/webrtc" "$TARGET_DIR/absl"
while IFS= read -r file; do
  [ -z "$file" ] && continue
  case "$file" in
    webrtc/*) source="$WAP_DIR/$file" ;;
    absl/*) source="$ABSL_DIR/$file" ;;
    *) echo "Unexpected path: $file" >&2; exit 1 ;;
  esac
  mkdir -p "$TARGET_DIR/$(dirname "$file")"
  cp "$source" "$TARGET_DIR/$file"
done < "$FILE_LIST"

# SwiftPM compiles every source for both macOS architectures. The two SSE
# files only build for x86, so they compile to nothing on arm64 (where the
# portable C paths run; NEON is left off).
for file in \
  webrtc/common_audio/third_party/ooura/fft_size_128/ooura_fft_sse2.cc \
  webrtc/common_audio/resampler/sinc_resampler_sse.cc; do
  path="$TARGET_DIR/$file"
  { printf '// Collabute: x86 only, see scripts/vendor-webrtc-aec3.sh\n#include "rtc_base/system/arch.h"\n#if defined(WEBRTC_ARCH_X86_FAMILY)\n'
    cat "$path"
    printf '\n#endif  // defined(WEBRTC_ARCH_X86_FAMILY)\n'; } > "$path.tmp"
  mv "$path.tmp" "$path"
done

cp "$WAP_DIR/COPYING" "$TARGET_DIR/LICENSE-webrtc"
cp "$WAP_DIR/webrtc/PATENTS" "$TARGET_DIR/PATENTS-webrtc" 2>/dev/null || cp "$WAP_DIR/PATENTS" "$TARGET_DIR/PATENTS-webrtc" 2>/dev/null || true
cp "$ABSL_DIR/LICENSE" "$TARGET_DIR/LICENSE-abseil"
echo "Vendored $(wc -l < "$FILE_LIST" | tr -d ' ') files into $TARGET_DIR"
