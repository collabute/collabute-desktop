import Foundation

/// One JSON line from Electron on stdin.
///
///     {"type":"state","state":{"kind":"dictating","caption":"hello"}}
///     {"type":"level","value":0.42}
///     {"type":"jobs","running":2,"progress":0.6}
struct InboundMessage: Decodable {
    let type: String
    let state: NotchState?
    let value: Double?
    let running: Int?
    let progress: Double?
}

/// A button on a card. Clicks go back to Electron as
/// `{"type":"action","id":"…"}`; Electron decides what happens.
struct NotchAction: Decodable, Equatable, Identifiable {
    enum Style: String, Decodable {
        case primary
        case secondary
    }

    var id: String
    var label: String
    var style: Style?
}

/// What the notch shows. Electron owns the state machine; the notch only draws.
struct NotchState: Decodable, Equatable {
    enum Kind: String, Decodable {
        case idle
        case dictating
        case finishing
        case agentListening
        case working
        case speaking
        case notice
    }

    enum Tone: String, Decodable {
        case info
        case success
        case error
    }

    var kind: Kind
    /// dictating / finishing: the last few words heard.
    var caption: String?
    /// agentListening: the live transcript.
    var transcript: String?
    /// working: one status line.
    var status: String?
    /// speaking / notice: headline and an optional second line.
    var title: String?
    var detail: String?
    var tone: Tone?
    /// speaking / notice: buttons under the text (approve, connect, …).
    var actions: [NotchAction]?

    var hasActions: Bool { !(actions ?? []).isEmpty }

    static let idle = NotchState(kind: .idle)
}

enum Outbound {
    static func send(_ payload: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: payload),
              let line = String(data: data, encoding: .utf8)
        else { return }
        FileHandle.standardOutput.write(Data((line + "\n").utf8))
    }
}

/// Decodes one stdin line; nil for anything malformed (ignored, never fatal).
func decodeInbound(_ line: String) -> InboundMessage? {
    guard let data = line.data(using: .utf8) else { return nil }
    return try? JSONDecoder().decode(InboundMessage.self, from: data)
}
