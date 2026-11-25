/// Turns per-frame readings into the events the contract asks for: active
/// speakers on every change and every 2 s, participants on change and every 10 s.
public struct ObservationTracker {
    public static let speakersHeartbeatMs: Int64 = 2_000
    public static let participantsHeartbeatMs: Int64 = 10_000

    private var speakers: (names: [String], confidence: Double, sentAt: Int64)?
    private var participants: (names: [String], selfName: String?, sentAt: Int64)?

    public init() {}

    public mutating func record(_ analysis: FrameAnalysis, at time: Int64) -> [SpeakerObservationEvent] {
        var events: [SpeakerObservationEvent] = []
        if let names = analysis.speakers,
           speakers.map({ $0.names != names || time - $0.sentAt >= Self.speakersHeartbeatMs }) ?? true {
            speakers = (names, analysis.confidence, time)
            events.append(.activeSpeakers(observedAt: time, names: names, confidence: analysis.confidence))
        }
        if let names = analysis.participants,
           participants.map({
               $0.names != names || $0.selfName != analysis.selfName || time - $0.sentAt >= Self.participantsHeartbeatMs
           }) ?? true {
            participants = (names, analysis.selfName, time)
            events.append(.participants(observedAt: time, names: names, selfName: analysis.selfName))
        }
        return events
    }

    /// Repeats the last readings when no frame changed them. ScreenCaptureKit
    /// sends no frames while the window is still, so the last reading holds.
    public mutating func heartbeat(at time: Int64) -> [SpeakerObservationEvent] {
        var events: [SpeakerObservationEvent] = []
        if let current = speakers, time - current.sentAt >= Self.speakersHeartbeatMs {
            speakers?.sentAt = time
            events.append(.activeSpeakers(observedAt: time, names: current.names, confidence: current.confidence))
        }
        if let current = participants, time - current.sentAt >= Self.participantsHeartbeatMs {
            participants?.sentAt = time
            events.append(.participants(observedAt: time, names: current.names, selfName: current.selfName))
        }
        return events
    }

    public mutating func reset() {
        speakers = nil
        participants = nil
    }
}
