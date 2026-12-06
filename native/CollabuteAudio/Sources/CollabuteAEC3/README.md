# CollabuteAEC3

WebRTC's AEC3 echo canceller, the one Chrome runs for Meet, built into the
`collabute-audio` helper. `MicrophoneEchoCanceller.swift` feeds it the system
audio as the reference and removes that audio's echo from the microphone, so
a call on laptop speakers is not transcribed a second time as the local user.

## Where it comes from

- `webrtc/`: webrtc-audio-processing 1.3 (BSD-3-Clause, `LICENSE-webrtc`,
  `PATENTS-webrtc`), PulseAudio's standalone copy of WebRTC's audio processing.
- `absl/`: abseil-cpp 20230125.1 headers (Apache-2.0, `LICENSE-abseil`), the
  version webrtc-audio-processing 1.3 pins.

Only the files the canceller compiles against are here (about 218), listed in
`../../scripts/webrtc-aec3-files.txt`. `../../scripts/vendor-webrtc-aec3.sh`
downloads both tarballs, checks their SHA-256 and re-creates both folders.
Don't edit them by hand.

## Changes from upstream

- `ooura_fft_sse2.cc` and `sinc_resampler_sse.cc` are wrapped in
  `#if defined(WEBRTC_ARCH_X86_FAMILY)` by the vendor script, because SwiftPM
  compiles every file for both arm64 and x86_64. arm64 runs the portable C
  paths (NEON is off), x86_64 the SSE2 ones.
- `avx2_unreachable.cc` (ours) defines the AVX2 entry points the code links
  against. AVX2 is never selected: `GetCPUInfo(kAVX2)` returns 0 without
  `WEBRTC_ENABLE_AVX2`, which this build doesn't set.
- `aec3_shim.cc` and `include/CollabuteAEC3.h` (ours) are the C interface
  Swift calls.
