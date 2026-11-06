import AppKit
import Foundation
import SwiftUI

/// Size of the physical notch on the current screen. Screens without one get
/// no notch at all: width is 0, and height is the top row of a floating card.
struct NotchGeometry: Equatable {
    var width: CGFloat
    var height: CGFloat
    /// False on screens without a notch: nothing is drawn at rest, and cards
    /// float below the menu bar.
    var isHardware: Bool

    static let fallback = NotchGeometry(width: 0, height: 34, isHardware: false)
}

/// The motion the notch uses everywhere: one spring for the shape, a softer
/// one for what's inside it.
enum NotchMotion {
    static var reduceMotion: Bool { NSWorkspace.shared.accessibilityDisplayShouldReduceMotion }
    /// The shape: a little life, settles fast, no wobble at the end.
    static var morph: Animation {
        reduceMotion ? .easeInOut(duration: 0.18) : .spring(response: 0.42, dampingFraction: 0.82)
    }
    /// Text and rows inside: no bounce.
    static var content: Animation {
        reduceMotion ? .easeInOut(duration: 0.15) : .spring(response: 0.32, dampingFraction: 1)
    }
}

/// Mic or speaker loudness, 20 times a second. Kept apart from the model so
/// only the orb and waveform redraw, not the whole notch.
@MainActor
final class LevelMeter: ObservableObject {
    static let count = 18
    @Published private(set) var levels: [CGFloat] = Array(repeating: 0.08, count: count)

    /// The latest level, 0–1.
    var current: CGFloat { levels.last ?? 0 }

    /// The latest level as sent, without the floor and gain the bars use;
    /// 0 once updates stop, so the glow settles. Read every frame by the
    /// glow without redrawing the notch.
    var live: CGFloat {
        Date().timeIntervalSince(liveAt) < 0.25 ? liveValue : 0
    }
    private var liveValue: CGFloat = 0
    private var liveAt = Date.distantPast

    func push(_ value: CGFloat) {
        liveValue = value
        liveAt = Date()
        var next = levels
        next.removeFirst()
        // Quiet rooms still show a little life; loud speech doesn't clip.
        next.append(max(0.08, min(1, value * 1.6)))
        levels = next
    }

    func reset() {
        levels = Array(repeating: 0.08, count: Self.count)
        liveValue = 0
    }
}

@MainActor
final class NotchModel: ObservableObject {
    static let levelCount = LevelMeter.count
    /// Done steps kept on the working card, newest last.
    static let maxSteps = 3

    @Published private(set) var state: NotchState = .idle
    let meter = LevelMeter()
    /// What the user asked, shown above the steps while Flow works.
    @Published private(set) var request: String?
    /// Steps Flow already finished on this request.
    @Published private(set) var doneSteps: [String] = []
    @Published private(set) var runningJobs = 0
    @Published private(set) var jobProgress: CGFloat = 0
    @Published private(set) var jobs: [JobItem] = []
    /// The pointer is resting on the notch: show the job tray.
    @Published private(set) var trayOpen = false
    /// Opened from the menu bar: stays open until a click elsewhere.
    private(set) var trayPinned = false
    /// The interface Flow is showing. Held apart from `state`, like the jobs,
    /// so it outlasts the speech that came with it.
    @Published private(set) var surface: FlowSurface?
    /// The words the helper draws itself, in the app's language.
    @Published private(set) var strings: NotchStrings = .english
    /// What the latest revision of a letter changed, worked out once when it
    /// arrives rather than on every redraw.
    private(set) var surfaceChanges: [Range<String.Index>] = []
    /// A sheet still has more below its fold, for the self-test.
    var surfaceHidesMore = false
    /// Room below the top row on this screen.
    @Published var availableHeight: CGFloat = NotchController.canvas.height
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
    /// Called when the user closes a surface.
    var onSurfaceClosed: (() -> Void)?
    /// Called when the jobs change, so the menu bar indicator can follow.
    var onJobsChanged: (() -> Void)?

    func apply(_ message: InboundMessage) {
        switch message.type {
        case "state":
            guard let next = message.state, next != state else { return }
            if state.kind == .idle && next.kind != .idle {
                onWake?()
                if trayPinned { setTrayOpen(false) }
            }
            if next.kind != state.kind { meter.reset() }
            let previous = state
            animate(NotchMotion.morph) {
                self.track(from: previous, to: next)
                self.state = next
            }
        case "level":
            guard let value = message.value else { return }
            meter.push(CGFloat(max(0, min(1, value))))
        case "jobs":
            runningJobs = max(0, message.running ?? 0)
            jobProgress = CGFloat(max(0, min(1, message.progress ?? 0)))
            let items = message.items ?? []
            if items != jobs { animate { self.jobs = items } }
            if items.isEmpty { setTrayOpen(false) }
            onJobsChanged?()
        case "surface":
            // Kept when a later message leaves them out.
            if let strings = message.strings, strings != self.strings { self.strings = strings }
            applySurface(message.surface)
        case "strings":
            // Sent when the helper starts and when the app's language changes.
            if let strings = message.strings, strings != self.strings { self.strings = strings }
        default:
            break
        }
    }

    /// The tray only exists over a resting notch with jobs in it.
    var showsTray: Bool { trayOpen && state.kind == .idle && !jobs.isEmpty && surface == nil }

    /// Dictation stays small, and a notice or a card with its own buttons
    /// needs the room: the surface waits behind them and comes back.
    var showsSurface: Bool {
        guard surface != nil else { return false }
        switch state.kind {
        case .dictating, .finishing, .notice:
            return false
        case .idle, .agentListening, .working, .speaking:
            return !(state.actions ?? []).contains { $0.id != StopButton.actionId }
        }
    }

    /// The user closed the surface. Whatever Flow is doing carries on.
    func closeSurface() {
        surfaceHidesMore = false
        animate {
            self.surface = nil
            self.surfaceChanges = []
        }
        onSurfaceClosed?()
    }

    /// The same surface moves forward in place; anything older is ignored.
    private func applySurface(_ next: FlowSurface?) {
        guard next != surface else { return }
        if let next, let current = surface, current.id == next.id, next.revision < current.revision { return }
        if surface == nil, next != nil, state.kind == .idle {
            onWake?()
            if trayPinned { setTrayOpen(false) }
        }
        // A press on the old revision never lands on the new one. A press on
        // a card in front of the surface isn't affected.
        if pressedAction?.hasPrefix("surface:") == true { pressedAction = nil }
        let changes = Self.changes(from: surface, to: next)
        animate {
            self.surfaceChanges = changes
            self.surface = next
        }
    }

    private static func changes(from old: FlowSurface?, to new: FlowSurface?) -> [Range<String.Index>] {
        guard let old, let new, old.id == new.id,
              case .letter(let before) = old.content, case .letter(let after) = new.content,
              before.body != after.body
        else { return [] }
        return WordDiff.changedRanges(old: before.body, new: after.body)
    }

    var needsYou: Bool { jobs.contains { $0.status == .needsYou } }

    func setTrayOpen(_ open: Bool) {
        if !open { trayPinned = false }
        guard open != trayOpen else { return }
        animate { self.trayOpen = open }
    }

    /// A tray can open from here: the notch is at rest, with jobs to show.
    var canOpenTray: Bool { state.kind == .idle && !jobs.isEmpty && surface == nil }

    /// The menu bar indicator's click: opens the tray, or closes it again.
    func toggleTray() {
        if trayPinned {
            setTrayOpen(false)
        } else if canOpenTray {
            trayPinned = true
            setTrayOpen(true)
        }
    }

    private func animate(_ animation: Animation = NotchMotion.morph, _ change: @escaping () -> Void) {
        guard animates else { return change() }
        withAnimation(animation) { change() }
    }

    /// Keeps the request and the steps behind it while Flow works on it.
    private func track(from previous: NotchState, to next: NotchState) {
        switch next.kind {
        case .agentListening:
            doneSteps = []
            if let heard = next.transcript, !heard.isEmpty { request = heard }
        case .working:
            if previous.kind == .agentListening, let heard = previous.transcript, !heard.isEmpty {
                request = heard
            }
            if previous.kind == .working, let done = previous.status, !done.isEmpty, done != next.status {
                doneSteps = Array((doneSteps + [done]).suffix(Self.maxSteps))
            } else if previous.kind != .working {
                doneSteps = []
            }
        case .idle, .dictating, .finishing:
            request = nil
            doneSteps = []
        case .speaking, .notice:
            break
        }
    }
}
