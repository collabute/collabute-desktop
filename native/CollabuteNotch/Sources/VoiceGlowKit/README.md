# VoiceGlowKit (vendored)

The SwiftUI port of [Voice Glow](https://libraries.dev/voice) by Jakub
Antalik, MIT (see LICENSE), from
`github.com/Jakubantalik/Libraries.dev` `packages/voice-glow/ports/ios/VoiceGlowKit`
at `4a71b01` (2026-10-27).

Changes from upstream:

- No `VoiceMeter`: the notch gets mic and speech levels from the app.
- The shader is compiled by `Shaders/build-shaders.sh` and embedded as
  `VoiceGlowShaderData.swift` instead of loaded from a resource bundle, so
  `swift build` works and the helper stays one file.
- Everything is `@available(macOS 14.0, *)`; on macOS 13 the notch keeps
  its own meters.
