import AppKit
import Foundation
import SwiftUI

/// Size of the physical notch on the current screen, or a stand-in pill
/// on screens without one.
struct NotchGeometry: Equatable {
    var width: CGFloat
    var height: CGFloat
    /// False on screens without a notch: idle stays invisible there.
    var isHardware: Bool

    static let fallback = NotchGeometry(width: 160, height: 26, isHardware: false)
}

@MainActor
final class NotchModel: ObservableObject {
    static let levelCount = 18

    @Published private(set) var state: NotchState = .idle
    @Published private(set) var levels: [CGFloat] = Array(repeating: 0.08, count: levelCount)
    @Published private(set) var runningJobs = 0
    @Published private(set) var jobProgress: CGFloat = 0
    @Published var geometry: NotchGeometry = .fallback
    /// The black shape's frame in the panel, for hit testing clicks.
    var shapeFrame: CGRect = .zero
    var animates = true

    /// Called when the shape leaves idle, so the panel can follow the mouse.
    var onWake: (() -> Void)?

    func apply(_ message: InboundMessage) {
        switch message.type {
        case "state":
            guard let next = message.state, next != state else { return }
            if state.kind == .idle && next.kind != .idle { onWake?() }
            if next.kind != state.kind { resetLevels() }
            let reduceMotion = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
            if animates {
                withAnimation(reduceMotion ? .easeInOut(duration: 0.15) : .spring(response: 0.36, dampingFraction: 0.84)) {
                    state = next
                }
            } else {
                state = next
            }
        case "level":
            guard let value = message.value else { return }
            pushLevel(CGFloat(max(0, min(1, value))))
        case "jobs":
            runningJobs = max(0, message.running ?? 0)
            jobProgress = CGFloat(max(0, min(1, message.progress ?? 0)))
        default:
            break
        }
    }

    private func pushLevel(_ value: CGFloat) {
        var next = levels
        next.removeFirst()
        // Quiet rooms still show a little life; loud speech doesn't clip.
        next.append(max(0.08, min(1, value * 1.6)))
        levels = next
    }

    private func resetLevels() {
        levels = Array(repeating: 0.08, count: Self.levelCount)
    }
}
