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
    @Published private(set) var jobs: [JobItem] = []
    /// Finished jobs not looked at yet: a green dot until the tray opens.
    @Published private(set) var unseenResults = 0
    /// The pointer is resting on the notch: show the job tray.
    @Published private(set) var trayOpen = false
    @Published var geometry: NotchGeometry = .fallback
    /// The black shape's frame in the panel, for hit testing clicks.
    var shapeFrame: CGRect = .zero
    /// Click targets by action id, in the same top-left panel coordinates.
    var actionFrames: [String: CGRect] = [:]
    @Published var hoveredAction: String?
    @Published var pressedAction: String?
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
            unseenResults = max(0, message.unseen ?? 0)
            let items = message.items ?? []
            if items != jobs { animate { self.jobs = items } }
            if items.isEmpty { setTrayOpen(false) }
        default:
            break
        }
    }

    /// The tray only exists over a resting notch with jobs in it.
    var showsTray: Bool { trayOpen && state.kind == .idle && !jobs.isEmpty }

    var needsYou: Bool { jobs.contains { $0.status == .needsYou } }

    func setTrayOpen(_ open: Bool) {
        guard open != trayOpen else { return }
        animate { self.trayOpen = open }
        // Opening the tray counts as seeing the results in it.
        if open && animates { Outbound.send(["type": "tray", "open": true]) }
    }

    private func animate(_ change: @escaping () -> Void) {
        guard animates else { return change() }
        let reduceMotion = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        withAnimation(reduceMotion ? .easeInOut(duration: 0.15) : .spring(response: 0.36, dampingFraction: 0.84)) {
            change()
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
