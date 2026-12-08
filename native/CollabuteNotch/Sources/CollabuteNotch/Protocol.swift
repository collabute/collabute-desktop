import Foundation

/// One JSON line from Electron on stdin.
///
///     {"type":"state","state":{"kind":"dictating","caption":"hello"}}
///     {"type":"level","value":0.42}
///     {"type":"jobs","running":2,"progress":0.6,"items":[{"id":"j1","title":"Draft replies","status":"running"}]}
///     {"type":"surface","surface":{…},"strings":{"cc":"Cc",…}}   (no surface clears it; see Surfaces/Surface.swift)
///     {"type":"strings","strings":{"listening":"Listening…",…}}  (the helper's own words, in the app's language)
///     {"type":"ax","ax":{"id":"r1","op":"read",…}}               (Mac control: read by AXRequest(line:), see Accessibility.swift)
struct InboundMessage: Decodable {
    let type: String
    let state: NotchState?
    let value: Double?
    let running: Int?
    let progress: Double?
    let items: [JobItem]?
    /// type "surface": a generative interface, or nil to clear the current one.
    let surface: FlowSurface?
    /// type "surface" or "strings": the words the helper draws itself, in the app's language.
    let strings: NotchStrings?
}

/// Words the helper draws on its own (recipient marks, "Listening…"), in the
/// app's language. Electron sends them when the helper starts, when the
/// language changes, and with surfaces; any that are missing or empty stay
/// English, and so does everything until they first arrive.
struct NotchStrings: Decodable, Equatable {
    var to: String
    var cc: String
    var bcc: String
    var listening: String
    var working: String

    static let english = NotchStrings(to: "To", cc: "Cc", bcc: "Bcc", listening: "Listening…", working: "Working…")

    private enum CodingKeys: String, CodingKey {
        case to, cc, bcc, listening, working
    }

    init(to: String, cc: String, bcc: String, listening: String, working: String) {
        self.to = to
        self.cc = cc
        self.bcc = bcc
        self.listening = listening
        self.working = working
    }

    /// Never fails: a bad word falls back to English rather than costing the
    /// surface it came with.
    init(from decoder: Decoder) throws {
        let c = try? decoder.container(keyedBy: CodingKeys.self)
        func word(_ key: CodingKeys, _ english: String) -> String {
            guard let value = try? c?.decodeIfPresent(String.self, forKey: key) else { return english }
            let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
            return trimmed.isEmpty ? english : trimmed
        }
        let english = NotchStrings.english
        to = word(.to, english.to)
        cc = word(.cc, english.cc)
        bcc = word(.bcc, english.bcc)
        listening = word(.listening, english.listening)
        working = word(.working, english.working)
    }
}

/// A background job in the tray. Row clicks go back as actions:
/// `open:<id>`, `approve:<id>`, `deny:<id>`, `cancel:<id>`, `watch:<id>`.
struct JobItem: Decodable, Equatable, Identifiable {
    enum Status: String, Decodable {
        case queued
        case running
        case needsYou = "needs_you"
        case done
        case failed
        case cancelled
    }

    var id: String
    var title: String
    var status: Status
    /// The current step, the question, or the result, in a few words.
    var detail: String?
    /// 0–1 while running, when known.
    var progress: Double?
    /// Working in a cloud browser: the row offers Watch.
    var watchable: Bool?

    var isActive: Bool { status == .queued || status == .running || status == .needsYou }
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
    /// speaking: what a held action would type, paste or run, shown whole
    /// as plain text in a scrolling box.
    var preview: String?
    var tone: Tone?
    /// speaking / notice: buttons under the text (approve, connect, …).
    var actions: [NotchAction]?

    var hasActions: Bool { !(actions ?? []).isEmpty }
    var canStop: Bool { (actions ?? []).contains { $0.id == StopButton.actionId } }

    static let idle = NotchState(kind: .idle)
}

enum Outbound {
    /// Self-tests read messages here instead of stdout.
    nonisolated(unsafe) static var sink: (([String: Any]) -> Void)?

    /// The AX queue and the main thread both write: one line at a time.
    private static let lock = NSLock()

    static func send(_ payload: [String: Any]) {
        lock.lock()
        defer { lock.unlock() }
        if let sink {
            sink(payload)
            return
        }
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
