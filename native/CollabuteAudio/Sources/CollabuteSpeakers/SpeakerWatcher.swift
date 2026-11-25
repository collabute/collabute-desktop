import Foundation
@preconcurrency import ScreenCaptureKit
@preconcurrency import SpeakerDetection

struct StartHint: Decodable {
    let app: MeetingApp?
    let meetingUrl: String?
    let selfName: String?
}

/// Finds the meeting window, keeps a capture session on it, follows the call
/// when its window closes or moves, and turns frame readings into events.
/// All state lives on `queue`.
@available(macOS 13.0, *)
final class SpeakerWatcher: @unchecked Sendable {
    static let discoveryInterval: TimeInterval = 2
    static let heartbeatInterval: TimeInterval = 1

    private let queue = DispatchQueue(label: "speakers.watcher")
    private let dumpDirectory: URL?
    private var hint: StartHint?
    private var running = false
    private var discovering = false
    private var session: CaptureSession?
    private var tracker = ObservationTracker()
    private var timers: [DispatchSourceTimer] = []
    private var lastDiscoveryError: String?

    init(dumpDirectory: URL?) {
        self.dumpDirectory = dumpDirectory
    }

    func start(_ hint: StartHint) {
        queue.async { [self] in
            if running { teardown() }
            self.hint = hint
            running = true
            lastDiscoveryError = nil
            Output.status("searching")
            timers = [
                repeating(every: Self.discoveryInterval) { [weak self] in self?.discover() },
                repeating(every: Self.heartbeatInterval) { [weak self] in self?.heartbeat() },
            ]
        }
    }

    func stop(then completion: @escaping () -> Void = {}) {
        queue.async { [self] in
            guard running else { return completion() }
            running = false
            let stopping = teardown()
            Task {
                await stopping?.stop()
                Output.status("stopped")
                completion()
            }
        }
    }

    @discardableResult
    private func teardown() -> CaptureSession? {
        timers.forEach { $0.cancel() }
        timers = []
        tracker.reset()
        let stopping = session
        session = nil
        return stopping
    }

    private func repeating(every interval: TimeInterval, _ action: @escaping () -> Void) -> DispatchSourceTimer {
        let timer = DispatchSource.makeTimerSource(queue: queue)
        timer.schedule(deadline: .now(), repeating: interval, leeway: .milliseconds(200))
        timer.setEventHandler(handler: action)
        timer.resume()
        return timer
    }

    private func discover() {
        guard running, !discovering else { return }
        discovering = true
        Task {
            do {
                let content = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: false)
                queue.async { [self] in
                    discovering = false
                    lastDiscoveryError = nil
                    handle(content.windows)
                }
            } catch {
                queue.async { [self] in
                    discovering = false
                    let message = "Window list unavailable (Screen Recording permission?): \(error.localizedDescription)"
                    if message != lastDiscoveryError {
                        lastDiscoveryError = message
                        Output.log("error", message)
                    }
                }
            }
        }
    }

    private func handle(_ windows: [SCWindow]) {
        guard running else { return }
        let ownPID = ProcessInfo.processInfo.processIdentifier
        let candidates = windows.compactMap { window -> WindowCandidate? in
            guard let owner = window.owningApplication, owner.processID != ownPID else { return nil }
            return WindowCandidate(
                windowID: window.windowID,
                bundleID: owner.bundleIdentifier,
                title: window.title ?? "",
                size: window.frame.size,
                isOnScreen: window.isOnScreen
            )
        }
        let best = WindowMatcher.best(in: candidates, preferring: hint?.app)

        if let current = session {
            let stillThere = candidates
                .first { $0.windowID == current.match.candidate.windowID }
                .flatMap { WindowMatcher.match($0, preferring: hint?.app) }
            if let stillThere, best.map({ $0.candidate.windowID == stillThere.candidate.windowID || $0.score <= stillThere.score }) ?? true {
                if abs(stillThere.candidate.size.width - current.size.width) > 8 ||
                    abs(stillThere.candidate.size.height - current.size.height) > 8 {
                    current.resize(to: stillThere.candidate.size)
                }
                return
            }
            Output.log("info", stillThere == nil ? "Meeting window closed" : "Call moved to another window")
            detach(current)
        }

        guard let best, let window = windows.first(where: { $0.windowID == best.candidate.windowID }) else { return }
        attach(window, match: best)
    }

    private func attach(_ window: SCWindow, match: WindowMatch) {
        let created: CaptureSession
        do {
            created = try CaptureSession(
                window: window,
                match: match,
                selfName: hint?.selfName,
                dumpDirectory: dumpDirectory,
                onAnalysis: { [weak self] session, analysis, observedAt in
                    self?.queue.async { self?.record(analysis, at: observedAt, from: session) }
                },
                onStop: { [weak self] session, error in
                    self?.queue.async { self?.lost(session, error: error) }
                }
            )
        } catch {
            Output.log("error", "Could not capture \(match.app.rawValue) window: \(error.localizedDescription)")
            return
        }
        session = created
        Task {
            do {
                try await created.start()
                queue.async { [self] in
                    guard session === created else { return }
                    Output.status("watching", app: match.app, windowTitle: match.candidate.title)
                }
            } catch {
                queue.async { [self] in
                    guard session === created else { return }
                    Output.log("error", "Could not start capture: \(error.localizedDescription)")
                    session = nil
                }
            }
        }
    }

    private func detach(_ current: CaptureSession) {
        session = nil
        tracker.reset()
        Task { await current.stop() }
        Output.status("searching")
    }

    private func lost(_ lostSession: CaptureSession, error: Error) {
        guard session === lostSession else { return }
        Output.log("warn", "Capture stopped: \(error.localizedDescription)")
        detach(lostSession)
    }

    private func record(_ analysis: FrameAnalysis, at observedAt: Int64, from source: CaptureSession) {
        guard running, session === source else { return }
        for event in tracker.record(analysis, at: observedAt) {
            Output.observation(event, app: source.match.app)
        }
    }

    private func heartbeat() {
        guard running, let current = session else { return }
        for event in tracker.heartbeat(at: CaptureClock.nowMilliseconds()) {
            Output.observation(event, app: current.match.app)
        }
    }
}
