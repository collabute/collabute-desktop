import Foundation
import SpeakerDetection

/// Everything the helper says goes out here: JSON lines for the app, or
/// readable lines in --print mode.
enum Output {
    static var readable = false
    private static let queue = DispatchQueue(label: "speakers.output")
    private static let encoder = JSONEncoder()

    private struct Status: Encodable {
        let type = "status"
        let state: String
        let app: MeetingApp?
        let method = "vision"
        let windowTitle: String?

        func encode(to encoder: Encoder) throws {
            var container = encoder.container(keyedBy: CodingKeys.self)
            try container.encode(type, forKey: .type)
            try container.encode(state, forKey: .state)
            try container.encode(app, forKey: .app)
            try container.encode(method, forKey: .method)
            try container.encode(windowTitle, forKey: .windowTitle)
        }

        private enum CodingKeys: String, CodingKey {
            case type, state, app, method, windowTitle
        }
    }

    private struct Observation: Encodable {
        let type = "observation"
        let event: SpeakerObservationEvent
        let app: MeetingApp
        let method = "vision"
    }

    private struct Log: Encodable {
        let type = "log"
        let level: String
        let message: String
    }

    static func status(_ state: String, app: MeetingApp? = nil, windowTitle: String? = nil) {
        if readable {
            write("status \(state)" + (app.map { " \($0.rawValue)" } ?? "") + (windowTitle.map { " \"\($0)\"" } ?? ""))
        } else {
            write(Status(state: state, app: app, windowTitle: windowTitle))
        }
    }

    static func observation(_ event: SpeakerObservationEvent, app: MeetingApp) {
        guard readable else { return write(Observation(event: event, app: app)) }
        switch event {
        case .activeSpeakers(_, let names, let confidence):
            write("speaking [\(names.joined(separator: ", "))] confidence \(String(format: "%.2f", confidence))")
        case .participants(_, let names, let selfName):
            write("participants [\(names.joined(separator: ", "))] self \(selfName ?? "-")")
        }
    }

    static func log(_ level: String, _ message: String) {
        if readable {
            write("\(level) \(message)")
        } else {
            write(Log(level: level, message: message))
        }
    }

    private static func write<T: Encodable>(_ value: T) {
        queue.async {
            guard let data = try? encoder.encode(value) else { return }
            FileHandle.standardOutput.write(data + Data([0x0A]))
        }
    }

    private static func write(_ line: String) {
        let formatter = DateFormatter()
        formatter.dateFormat = "HH:mm:ss.SSS"
        let stamped = "\(formatter.string(from: Date())) \(line)\n"
        queue.async {
            FileHandle.standardOutput.write(Data(stamped.utf8))
        }
    }
}
