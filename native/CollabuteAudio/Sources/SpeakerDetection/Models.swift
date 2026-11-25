import Foundation

public enum MeetingApp: String, Codable, CaseIterable {
    case zoom
    case teams
    case meet
    case slack
    case webex
    case other
}

public enum SpeakerObservationEvent: Equatable {
    case activeSpeakers(observedAt: Int64, names: [String], confidence: Double)
    case participants(observedAt: Int64, names: [String], selfName: String?)

    public var observedAt: Int64 {
        switch self {
        case .activeSpeakers(let observedAt, _, _), .participants(let observedAt, _, _):
            return observedAt
        }
    }
}

extension SpeakerObservationEvent: Encodable {
    private enum CodingKeys: String, CodingKey {
        case type
        case observedAt
        case names
        case confidence
        case selfName
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        switch self {
        case .activeSpeakers(let observedAt, let names, let confidence):
            try container.encode("ACTIVE_SPEAKERS", forKey: .type)
            try container.encode(observedAt, forKey: .observedAt)
            try container.encode(names, forKey: .names)
            try container.encode((confidence * 100).rounded() / 100, forKey: .confidence)
        case .participants(let observedAt, let names, let selfName):
            try container.encode("PARTICIPANTS", forKey: .type)
            try container.encode(observedAt, forKey: .observedAt)
            try container.encode(names, forKey: .names)
            try container.encode(selfName, forKey: .selfName)
        }
    }
}
