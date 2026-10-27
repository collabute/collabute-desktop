import Foundation
import SwiftUI

/// Voice Glow's shader, compiled ahead of time and embedded in the binary
/// (Shaders/build-shaders.sh). The upstream package loads it from a SwiftPM
/// resource bundle, which only Xcode builds; the notch ships as one file.
@available(macOS 14.0, *)
enum VoiceGlowShaders {
    private static let data = Data(base64Encoded: VoiceGlowShaderData.base64)

    static var isAvailable: Bool { data != nil }

    static let library: ShaderLibrary = data.map { ShaderLibrary(data: $0) } ?? .default
}
