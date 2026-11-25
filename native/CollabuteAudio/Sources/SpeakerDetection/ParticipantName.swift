import Foundation

public enum ParticipantName {
    private static let placeholders: Set<String> = [
        "you", "me", "presentation", "presenting", "participant", "participants",
        "unknown", "someone", "guest", "host", "device", "devices",
    ]
    private static let roleSuffix = try! NSRegularExpression(
        pattern: #"\s*[(\[]\s*(you|me|host|co-host|cohost|guest|organi[sz]er|presenter|external|unverified|moderator|attendee)\s*[)\]]\s*$"#,
        options: [.caseInsensitive]
    )
    private static let selfSuffix = try! NSRegularExpression(
        pattern: #"[(\[]\s*(you|me)\s*[)\]]"#,
        options: [.caseInsensitive]
    )
    private static let urlPattern = try! NSRegularExpression(
        pattern: #"(https?://|www\.|meet\.google\.com|\.(com|net|org|io|ai)\b/?)"#,
        options: [.caseInsensitive]
    )
    private static let nonHuman = try! NSRegularExpression(
        pattern: #"\b(notetaker|note\s+taker|meeting\s+bot|transcription\s+bot)\b"#,
        options: [.caseInsensitive]
    )

    /// Wire form of a name shown on screen, or nil when it is not a person's name.
    public static func sanitize(_ raw: String) -> String? {
        var value = raw.precomposedStringWithCompatibilityMapping
        value = String(value.unicodeScalars.map { CharacterSet.controlCharacters.contains($0) ? " " : Character($0) })
        value = value.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
        while let match = roleSuffix.firstMatch(in: value, range: NSRange(value.startIndex..., in: value)),
              let range = Range(match.range, in: value) {
            value.removeSubrange(range)
        }
        value = value.trimmingCharacters(in: .whitespaces.union(CharacterSet(charactersIn: "|•·-–—:,")))

        guard !value.isEmpty, value.count <= 80 else { return nil }
        guard value.unicodeScalars.contains(where: { CharacterSet.letters.contains($0) }) else { return nil }
        guard !placeholders.contains(value.lowercased()) else { return nil }
        guard !value.contains("@") else { return nil }
        let range = NSRange(value.startIndex..., in: value)
        guard urlPattern.firstMatch(in: value, range: range) == nil else { return nil }
        guard nonHuman.firstMatch(in: value, range: range) == nil else { return nil }
        return value
    }

    /// True when the label marks the local user's own tile, like "Sara (You)".
    public static func isSelfLabel(_ raw: String) -> Bool {
        selfSuffix.firstMatch(in: raw, range: NSRange(raw.startIndex..., in: raw)) != nil
    }

    public static func matches(_ a: String, _ b: String) -> Bool {
        a.compare(b, options: [.caseInsensitive, .diacriticInsensitive]) == .orderedSame
    }

    /// The roster spelling of an OCR'd name, so "Sara K," and "Sara K." count
    /// as one person: the closest roster name within a small edit distance,
    /// or the one roster name a cut-off label ("Sara Ahma…") starts.
    /// Returns the name unchanged when nothing on the roster is close.
    public static func snap(_ name: String, to roster: [String]) -> String {
        let key = matchKey(name)
        guard !key.isEmpty else { return name }
        var best: (name: String, distance: Int)?
        for candidate in roster {
            let distance = editDistance(key, matchKey(candidate))
            if distance < (best?.distance ?? .max) { best = (candidate, distance) }
        }
        if let best, best.distance <= min(2, max(1, key.count / 4)) {
            return best.name
        }

        let truncated = name.hasSuffix("…") || name.hasSuffix("...")
        if truncated, key.count >= 4 {
            let prefixed = roster.filter { matchKey($0).hasPrefix(key) }
            if prefixed.count == 1 { return prefixed[0] }
        }
        return name
    }

    static func matchKey(_ name: String) -> String {
        let folded = name.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil)
        let spaced = String(String.UnicodeScalarView(folded.unicodeScalars.map { scalar -> Unicode.Scalar in
            CharacterSet.alphanumerics.contains(scalar) ? scalar : " "
        }))
        return spaced.split(separator: " ").joined(separator: " ")
    }

    static func editDistance(_ a: String, _ b: String) -> Int {
        let a = Array(a), b = Array(b)
        guard !a.isEmpty else { return b.count }
        guard !b.isEmpty else { return a.count }
        var previous = Array(0...b.count)
        for i in 1...a.count {
            var current = [i] + Array(repeating: 0, count: b.count)
            for j in 1...b.count {
                current[j] = min(
                    previous[j] + 1,
                    current[j - 1] + 1,
                    previous[j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1)
                )
            }
            previous = current
        }
        return previous[b.count]
    }
}
