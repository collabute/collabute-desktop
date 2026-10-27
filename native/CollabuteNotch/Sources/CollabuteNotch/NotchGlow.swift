import Foundation
import SwiftUI
import VoiceGlowKit

/// What the glow along the notch's bottom edge is showing.
enum GlowMode: Equatable {
    case off
    /// The user dictating (fn): a small glow that follows the mic.
    case dictation
    /// Flow listening to the user: cool colours, following the mic.
    case listening
    /// Flow working: the glow gathered into one beam, sweeping.
    case working
    /// Flow talking: warm colours, following Flow's voice.
    case speaking

    static func `for`(_ kind: NotchState.Kind) -> GlowMode {
        switch kind {
        case .dictating: return .dictation
        case .agentListening: return .listening
        case .working: return .working
        case .speaking: return .speaking
        case .idle, .finishing, .notice: return .off
        }
    }
}

/// The notch's black shape with Voice Glow (libraries.dev) rising from its
/// bottom edge. The glow sits under the text, so the words stay on top. On
/// macOS 13, which has no SwiftUI shaders, it's just the black shape.
struct NotchGlow<Content: View>: View {
    let mode: GlowMode
    let meter: LevelMeter
    let cornerRadius: CGFloat
    /// The shape is only the menu bar's height (dictation without a caption).
    let compact: Bool
    @ViewBuilder let content: () -> Content

    @State private var sweep = SweepClock()

    var body: some View {
        if #available(macOS 14.0, *) {
            let shown = mode == .off ? sweep.lastMode : mode
            VoiceGlow(
                type: compact ? .pill : .standard,
                levelProvider: { mode == .working ? 0 : Double(meter.live) },
                motion: shown == .working ? { sweep.motion() } : nil,
                active: mode != .off,
                colorVariant: Self.palette(shown),
                theme: .dark,
                cornerRadius: Double(cornerRadius),
                options: Self.options
            ) {
                content()
            }
            .onChange(of: mode, initial: true) { _, next in sweep.enter(next) }
        } else {
            content()
        }
    }

    /// Flow's own colours (blue, cyan, violet) while it listens and works,
    /// all of them while it talks, and a plain ice glow for dictation.
    @available(macOS 14.0, *)
    private static func palette(_ mode: GlowMode) -> VoiceGlowColorVariant {
        switch mode {
        case .speaking: return .colorful
        case .listening, .working: return .ocean
        case .dictation, .off: return .ice
        }
    }

    /// The app sends loudness already scaled up (×3 to ×5), where the glow
    /// expects a raw level; a lower gain keeps normal speech mid-range.
    @available(macOS 14.0, *)
    private static var options: VoiceGlowOptions {
        var options = VoiceGlowOptions()
        options.sensitivity = 2.2
        options.threshold = 0.03
        options.idle = 0.16
        return options
    }

    /// Below a hardware notch the dictation pill grows this much, so the glow
    /// shows under the camera instead of behind it.
    static var dictationStrip: CGFloat { Notch.hasGlow ? 10 : 0 }
}

/// Drives the working beam: it gathers over half a second, then glides from
/// side to side, stretching as it moves.
final class SweepClock {
    private var since = Date()
    private(set) var lastMode: GlowMode = .off

    func enter(_ mode: GlowMode) {
        if mode == .working && lastMode != .working { since = Date() }
        if mode != .off { lastMode = mode }
    }

    @available(macOS 14.0, *)
    func motion(now: Date = Date()) -> VoiceGlowMotion {
        let t = now.timeIntervalSince(since)
        let gathered = min(1, t / 0.5)
        let eased = gathered * gathered * (3 - 2 * gathered)
        let phase = t * 2 * .pi / 2.6
        return VoiceGlowMotion(
            gather: eased,
            offset: sin(phase) * 0.8 * eased,
            stretch: abs(cos(phase)) * 0.45,
            heldLevel: 0.7,
            cornerFollow: 0.2
        )
    }
}
