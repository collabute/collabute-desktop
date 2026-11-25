import CoreGraphics
import Foundation

public struct WindowCandidate {
    public let windowID: UInt32
    public let bundleID: String
    public let title: String
    public let size: CGSize
    public let isOnScreen: Bool

    public init(windowID: UInt32, bundleID: String, title: String, size: CGSize, isOnScreen: Bool) {
        self.windowID = windowID
        self.bundleID = bundleID
        self.title = title
        self.size = size
        self.isOnScreen = isOnScreen
    }
}

public struct WindowMatch {
    public let candidate: WindowCandidate
    public let app: MeetingApp
    public let score: Int
}

/// Finds the window that shows a call, by owning app and window title.
public enum WindowMatcher {
    static let browsers: Set<String> = [
        "com.google.Chrome", "com.google.Chrome.beta", "com.google.Chrome.canary",
        "com.apple.Safari", "com.apple.SafariTechnologyPreview",
        "company.thebrowser.Browser", "com.microsoft.edgemac", "com.brave.Browser",
        "org.mozilla.firefox", "org.mozilla.firefoxdeveloperedition",
        "net.imput.helium", "com.vivaldi.Vivaldi", "com.operasoftware.Opera", "company.thebrowser.dia",
        "ai.perplexity.comet", "app.zen-browser.zen", "com.kagi.kagimacOS", "org.chromium.Chromium",
    ]
    static let webexBundles: Set<String> = ["Cisco-Systems.Spark", "com.webex.meetingmanager", "com.cisco.webexmeetingsapp"]
    static let teamsBundles: Set<String> = ["com.microsoft.teams2", "com.microsoft.teams"]

    private static let productOnlyTitles: Set<String> = [
        "", "meet", "google meet", "zoom", "zoom.us", "zoom workplace", "zoom cloud meetings",
        "microsoft teams", "teams", "webex", "cisco webex", "slack",
    ]
    private static let meetingCode = try! NSRegularExpression(pattern: #"\b[a-z]{3}-[a-z]{4}-[a-z]{3}\b"#)
    private static let teamsShell = try! NSRegularExpression(
        pattern: #"^(chat|calendar|activity|calls|files|teams|apps|help|communities|one|sign in|download teams)\b"#,
        options: [.caseInsensitive]
    )

    public static func best(in candidates: [WindowCandidate], preferring hint: MeetingApp?) -> WindowMatch? {
        candidates
            .compactMap { match($0, preferring: hint) }
            .max { ($0.score, $0.candidate.size.width * $0.candidate.size.height) < ($1.score, $1.candidate.size.width * $1.candidate.size.height) }
    }

    public static func match(_ candidate: WindowCandidate, preferring hint: MeetingApp?) -> WindowMatch? {
        guard candidate.size.width >= 320, candidate.size.height >= 200,
              let (app, base) = classify(candidate) else { return nil }
        let score = base + (candidate.isOnScreen ? 2 : 0) + (app == hint ? 5 : 0)
        return WindowMatch(candidate: candidate, app: app, score: score)
    }

    private static func classify(_ candidate: WindowCandidate) -> (MeetingApp, Int)? {
        let title = candidate.title.trimmingCharacters(in: .whitespacesAndNewlines)
        let lower = title.lowercased()
        let stripped = lower
            .replacingOccurrences(of: #"\s*[-|–—]\s*(google meet|zoom|microsoft teams|webex)\s*$"#, with: "", options: .regularExpression)
            .trimmingCharacters(in: .whitespaces)

        if browsers.contains(candidate.bundleID) {
            return isMeetTitle(lower) ? (.meet, 3) : nil
        }
        switch candidate.bundleID {
        case "us.zoom.xos":
            return lower.contains("zoom meeting") || lower.contains("zoom webinar") ? (.zoom, 3) : nil
        case "com.tinyspeck.slackmacgap":
            return lower.contains("huddle") ? (.slack, 3) : nil
        case let bundle where teamsBundles.contains(bundle):
            guard !productOnlyTitles.contains(stripped),
                  teamsShell.firstMatch(in: stripped, range: NSRange(stripped.startIndex..., in: stripped)) == nil
            else { return nil }
            return (.teams, lower.contains("meeting") || lower.contains("call") ? 3 : 2)
        case let bundle where webexBundles.contains(bundle):
            guard !productOnlyTitles.contains(stripped) else { return nil }
            return (.webex, lower.contains("meeting") ? 3 : 2)
        default:
            return nil
        }
    }

    private static func isMeetTitle(_ lower: String) -> Bool {
        if lower.contains("meet.google.com") { return true }
        if meetingCode.firstMatch(in: lower, range: NSRange(lower.startIndex..., in: lower)) != nil,
           lower.contains("meet") { return true }
        if let range = lower.range(of: #"^meet\s*[-–—:]\s*"#, options: .regularExpression) {
            return !productOnlyTitles.contains(String(lower[range.upperBound...]).trimmingCharacters(in: .whitespaces))
        }
        if let range = lower.range(of: #"\s*[-|–—]\s*google meet\b"#, options: .regularExpression) {
            return !productOnlyTitles.contains(String(lower[..<range.lowerBound]).trimmingCharacters(in: .whitespaces))
        }
        return false
    }
}
