import CoreGraphics
import XCTest
@testable import SpeakerDetection

final class ParticipantNameTests: XCTestCase {
    func testStripsRoleSuffixesAndNormalizes() {
        XCTAssertEqual(ParticipantName.sanitize("  Sara   Ahmadi (You) "), "Sara Ahmadi")
        XCTAssertEqual(ParticipantName.sanitize("Omid (Host) (Guest)"), "Omid")
        XCTAssertEqual(ParticipantName.sanitize("Lena [Co-host]"), "Lena")
        XCTAssertEqual(ParticipantName.sanitize("Ｓａｒａ"), "Sara")
    }

    func testDropsWhatIsNotAPersonsName() {
        XCTAssertNil(ParticipantName.sanitize("You"))
        XCTAssertNil(ParticipantName.sanitize("Presentation"))
        XCTAssertNil(ParticipantName.sanitize("participant"))
        XCTAssertNil(ParticipantName.sanitize("sara@example.com"))
        XCTAssertNil(ParticipantName.sanitize("https://meet.google.com/abc-defg-hij"))
        XCTAssertNil(ParticipantName.sanitize("Otter Notetaker"))
        XCTAssertNil(ParticipantName.sanitize("12:30"))
        XCTAssertNil(ParticipantName.sanitize(String(repeating: "a", count: 81)))
    }

    func testSnapsOCRVariantsToTheRosterSpelling() {
        let roster = ["Sara K.", "Sara Ahmadi", "Omid Karimi"]
        XCTAssertEqual(ParticipantName.snap("Sara K,", to: roster), "Sara K.")
        XCTAssertEqual(ParticipantName.snap("Sara K", to: roster), "Sara K.")
        XCTAssertEqual(ParticipantName.snap("0mid Karimi", to: roster), "Omid Karimi")
        XCTAssertEqual(ParticipantName.snap("Sara Ahma…", to: roster), "Sara Ahmadi")
        XCTAssertEqual(ParticipantName.snap("Lena Fischer", to: roster), "Lena Fischer")
        XCTAssertEqual(ParticipantName.snap("Sara", to: roster), "Sara")
        XCTAssertEqual(ParticipantName.snap("Omid", to: []), "Omid")
    }

    func testRecognizesTheLocalUsersLabel() {
        XCTAssertTrue(ParticipantName.isSelfLabel("Behrooz Evans (You)"))
        XCTAssertTrue(ParticipantName.isSelfLabel("Behrooz (me)"))
        XCTAssertFalse(ParticipantName.isSelfLabel("Behrooz (Host)"))
    }
}

final class WindowMatcherTests: XCTestCase {
    private func window(_ bundle: String, _ title: String, id: UInt32 = 1, width: CGFloat = 1200, onScreen: Bool = true) -> WindowCandidate {
        WindowCandidate(windowID: id, bundleID: bundle, title: title, size: CGSize(width: width, height: 800), isOnScreen: onScreen)
    }

    func testFindsCallWindowsByAppAndTitle() {
        XCTAssertEqual(WindowMatcher.match(window("us.zoom.xos", "Zoom Meeting"), preferring: nil)?.app, .zoom)
        XCTAssertNil(WindowMatcher.match(window("us.zoom.xos", "Zoom Workplace"), preferring: nil))
        XCTAssertEqual(WindowMatcher.match(window("com.google.Chrome", "Meet - abc-defg-hij"), preferring: nil)?.app, .meet)
        XCTAssertEqual(WindowMatcher.match(window("company.thebrowser.Browser", "Weekly sync - Google Meet"), preferring: nil)?.app, .meet)
        XCTAssertEqual(WindowMatcher.match(window("com.apple.Safari", "Meet – Design review"), preferring: nil)?.app, .meet)
        XCTAssertNil(WindowMatcher.match(window("com.google.Chrome", "Google Meet"), preferring: nil))
        XCTAssertNil(WindowMatcher.match(window("com.google.Chrome", "Inbox - Gmail"), preferring: nil))
        XCTAssertEqual(WindowMatcher.match(window("com.microsoft.teams2", "Standup | Microsoft Teams"), preferring: nil)?.app, .teams)
        XCTAssertNil(WindowMatcher.match(window("com.microsoft.teams2", "Chat | Microsoft Teams"), preferring: nil))
        XCTAssertNil(WindowMatcher.match(window("com.microsoft.teams", "Microsoft Teams"), preferring: nil))
        XCTAssertEqual(WindowMatcher.match(window("com.tinyspeck.slackmacgap", "Huddle: #design"), preferring: nil)?.app, .slack)
        XCTAssertNil(WindowMatcher.match(window("com.tinyspeck.slackmacgap", "general - Acme - Slack"), preferring: nil))
        XCTAssertEqual(WindowMatcher.match(window("Cisco-Systems.Spark", "Sara's Personal Room meeting"), preferring: nil)?.app, .webex)
        XCTAssertNil(WindowMatcher.match(window("us.zoom.xos", "Zoom Meeting", width: 200), preferring: nil))
    }

    func testPrefersTheHintedAppAndOnScreenWindows() {
        let zoom = window("us.zoom.xos", "Zoom Meeting", id: 1)
        let meet = window("com.google.Chrome", "Meet - abc-defg-hij", id: 2)
        XCTAssertEqual(WindowMatcher.best(in: [zoom, meet], preferring: .meet)?.candidate.windowID, 2)
        XCTAssertEqual(WindowMatcher.best(in: [zoom, meet], preferring: .zoom)?.candidate.windowID, 1)

        let hidden = window("us.zoom.xos", "Zoom Meeting", id: 3, onScreen: false)
        XCTAssertEqual(WindowMatcher.best(in: [hidden, meet], preferring: nil)?.candidate.windowID, 2)
    }
}

final class TileSegmenterTests: XCTestCase {
    func testFindsEveryTileOfAGalleryAndSkipsTheToolbar() throws {
        let fixture = SyntheticWindow.gallery(["A", "B", "C", "D", "E", "F"], columns: 3, style: .zoom)
        let pixels = try XCTUnwrap(PixelImage(fixture.image))
        let background = TileSegmenter.backgroundColor(of: pixels)
        XCTAssertTrue(background.isClose(to: SyntheticWindow.Style.zoom.background, tolerance: 6))

        let tiles = TileSegmenter.tiles(in: pixels, background: background)
        XCTAssertEqual(tiles.count, 6)
        for (found, expected) in zip(tiles, fixture.tiles) {
            XCTAssertEqual(found.minX, expected.minX, accuracy: 3)
            XCTAssertEqual(found.minY, expected.minY, accuracy: 3)
            XCTAssertEqual(found.width, expected.width, accuracy: 4)
            XCTAssertEqual(found.height, expected.height, accuracy: 4)
        }
    }

    func testScoresOnlyTheHighlightedTilesBorder() throws {
        let fixture = SyntheticWindow.gallery(["A", "B", "C", "D"], columns: 2, style: .teams, speaking: [2])
        let pixels = try XCTUnwrap(PixelImage(fixture.image))
        let profile = try XCTUnwrap(HighlightProfile.forApp(.teams))
        let coverage = fixture.tiles.map { profile.borderCoverage(of: $0, in: pixels) }
        XCTAssertGreaterThan(coverage[2], 0.9)
        XCTAssertLessThan(coverage.enumerated().filter { $0.offset != 2 }.map(\.element).max()!, 0.1)
    }
}

final class FrameAnalyzerTests: XCTestCase {
    private let names = ["Sara Ahmadi", "Omid Karimi", "Priya Raman", "Lena Fischer", "Diego Ortiz", "Behrooz Evans"]

    private func analyze(_ image: CGImage, app: MeetingApp, selfName: String? = nil) -> FrameAnalysis? {
        FrameAnalyzer(app: app, selfName: selfName, recognizer: VisionTextRecognizer())
            .analyze(image, at: 1_000, includeParticipants: true)
    }

    func testReadsTheSpeakerZoomOutlinesInGreen() throws {
        let fixture = SyntheticWindow.gallery(names, columns: 3, style: .zoom, speaking: [2])
        let analysis = try XCTUnwrap(analyze(fixture.image, app: .zoom))
        XCTAssertEqual(analysis.speakers, ["Priya Raman"])
        XCTAssertGreaterThan(analysis.confidence, 0.9)
        XCTAssertEqual(analysis.participants, names.sorted())
    }

    func testReadsTheSpeakerTeamsOutlines() throws {
        let fixture = SyntheticWindow.gallery(Array(names.prefix(4)), columns: 2, style: .teams, speaking: [1])
        XCTAssertEqual(analyze(fixture.image, app: .teams)?.speakers, ["Omid Karimi"])
    }

    func testReadsTheSpeakerMeetOutlinesInBlue() throws {
        let fixture = SyntheticWindow.gallery(Array(names.prefix(4)), columns: 2, style: .meet, speaking: [3])
        XCTAssertEqual(analyze(fixture.image, app: .meet)?.speakers, ["Lena Fischer"])
    }

    func testReadsTheMeetSpeakerFromTheAudioIndicatorAlone() throws {
        let fixture = SyntheticWindow.gallery(Array(names.prefix(4)), columns: 2, style: .meet, speaking: [0], borders: false, indicators: true)
        let analysis = try XCTUnwrap(analyze(fixture.image, app: .meet))
        XCTAssertEqual(analysis.speakers, ["Sara Ahmadi"])
        XCTAssertEqual(analysis.confidence, 0.6, accuracy: 0.001)
    }

    func testReadsTwoSlackSpeakersAtOnce() throws {
        let fixture = SyntheticWindow.gallery(Array(names.prefix(3)), columns: 3, style: .slack, speaking: [0, 2])
        XCTAssertEqual(analyze(fixture.image, app: .slack)?.speakers, ["Priya Raman", "Sara Ahmadi"])
    }

    func testReportsNobodyWhenNoTileIsLit() throws {
        let fixture = SyntheticWindow.gallery(names, columns: 3, style: .zoom)
        let analysis = try XCTUnwrap(analyze(fixture.image, app: .zoom))
        XCTAssertEqual(analysis.speakers, [])
        XCTAssertEqual(analysis.confidence, 1)
    }

    func testIgnoresAnotherAppsHighlightColour() throws {
        let fixture = SyntheticWindow.gallery(Array(names.prefix(4)), columns: 2, style: .meet, speaking: [1])
        XCTAssertEqual(analyze(fixture.image, app: .zoom)?.speakers, [])
    }

    func testTakesZoomSpeakerViewsLargeTileAtLowerConfidence() throws {
        let fixture = SyntheticWindow.speakerView(speaker: "Diego Ortiz", thumbnails: ["Sara Ahmadi", "Omid Karimi", "Lena Fischer"])
        let analysis = try XCTUnwrap(analyze(fixture.image, app: .zoom))
        XCTAssertEqual(analysis.speakers, ["Diego Ortiz"])
        XCTAssertEqual(analysis.confidence, 0.5, accuracy: 0.001)
    }

    func testFindsTheLocalUserFromTheTileLabelOrTheHint() throws {
        let labelled = SyntheticWindow.gallery(["Sara Ahmadi", "Behrooz Evans (You)"], columns: 2, style: .zoom)
        let fromLabel = try XCTUnwrap(analyze(labelled.image, app: .zoom))
        XCTAssertEqual(fromLabel.participants, ["Behrooz Evans", "Sara Ahmadi"])
        XCTAssertEqual(fromLabel.selfName, "Behrooz Evans")

        let plain = SyntheticWindow.gallery(["Sara Ahmadi", "Behrooz Evans"], columns: 2, style: .zoom)
        XCTAssertEqual(analyze(plain.image, app: .zoom, selfName: "behrooz evans")?.selfName, "Behrooz Evans")
        XCTAssertNil(analyze(plain.image, app: .zoom)?.selfName)
    }

    func testSnapsASpeakersOCRVariantToTheRoster() throws {
        let recognizer = ScriptedRecognizer(text: "Priya R.")
        let analyzer = FrameAnalyzer(app: .zoom, selfName: nil, recognizer: recognizer)
        let first = SyntheticWindow.gallery(names, columns: 3, style: .zoom, speaking: [0])
        XCTAssertEqual(analyzer.analyze(first.image, at: 0, includeParticipants: true)?.participants, ["Priya R."])

        recognizer.text = "Priya R,"
        let second = SyntheticWindow.gallery(names, columns: 3, style: .zoom, speaking: [1])
        XCTAssertEqual(analyzer.analyze(second.image, at: 333, includeParticipants: false)?.speakers, ["Priya R."])
    }

    func testLeavesSpeakersUnknownWhenALitTilesNameCannotBeRead() throws {
        let fixture = SyntheticWindow.gallery(names, columns: 3, style: .zoom, speaking: [4])
        let analysis = FrameAnalyzer(app: .zoom, selfName: nil, recognizer: BlindRecognizer())
            .analyze(fixture.image, at: 0, includeParticipants: false)
        XCTAssertNotNil(analysis)
        XCTAssertNil(analysis?.speakers)
    }

    func testReadsASteadyTileOnceAndReadsItAgainWhenItChangesHands() throws {
        let recognizer = CountingRecognizer(VisionTextRecognizer())
        let analyzer = FrameAnalyzer(app: .zoom, selfName: nil, recognizer: recognizer)
        let first = SyntheticWindow.gallery(names, columns: 3, style: .zoom, speaking: [1])

        XCTAssertEqual(analyzer.analyze(first.image, at: 0, includeParticipants: false)?.speakers, ["Omid Karimi"])
        let afterFirst = recognizer.calls
        XCTAssertEqual(analyzer.analyze(first.image, at: 333, includeParticipants: false)?.speakers, ["Omid Karimi"])
        XCTAssertEqual(recognizer.calls, afterFirst)

        var swapped = names
        swapped[1] = "Mina Sato"
        let second = SyntheticWindow.gallery(swapped, columns: 3, style: .zoom, speaking: [1])
        XCTAssertEqual(analyzer.analyze(second.image, at: 666, includeParticipants: false)?.speakers, ["Mina Sato"])
        XCTAssertGreaterThan(recognizer.calls, afterFirst)
    }
}

final class ObservationTrackerTests: XCTestCase {
    private func reading(_ speakers: [String]?, participants: [String]? = nil, selfName: String? = nil) -> FrameAnalysis {
        FrameAnalysis(speakers: speakers, confidence: 0.9, participants: participants, selfName: selfName)
    }

    func testEmitsSpeakersOnChangeAndAsAHeartbeat() {
        var tracker = ObservationTracker()
        XCTAssertEqual(tracker.record(reading(["Sara"]), at: 0), [.activeSpeakers(observedAt: 0, names: ["Sara"], confidence: 0.9)])
        XCTAssertEqual(tracker.record(reading(["Sara"]), at: 500), [])
        XCTAssertEqual(tracker.record(reading(nil), at: 700), [])
        XCTAssertEqual(tracker.record(reading([]), at: 900), [.activeSpeakers(observedAt: 900, names: [], confidence: 0.9)])
        XCTAssertEqual(tracker.heartbeat(at: 2_000), [])
        XCTAssertEqual(tracker.heartbeat(at: 2_900), [.activeSpeakers(observedAt: 2_900, names: [], confidence: 0.9)])
        XCTAssertEqual(tracker.record(reading([]), at: 4_950), [.activeSpeakers(observedAt: 4_950, names: [], confidence: 0.9)])
    }

    func testEmitsParticipantsOnChangeAndEveryTenSeconds() {
        var tracker = ObservationTracker()
        let first = tracker.record(reading([], participants: ["Omid", "Sara"], selfName: "Sara"), at: 0)
        XCTAssertTrue(first.contains(.participants(observedAt: 0, names: ["Omid", "Sara"], selfName: "Sara")))
        XCTAssertEqual(tracker.record(reading([], participants: ["Omid", "Sara"], selfName: "Sara"), at: 1_000).count, 0)
        XCTAssertTrue(tracker.record(reading([], participants: ["Lena", "Omid", "Sara"], selfName: "Sara"), at: 1_500)
            .contains(.participants(observedAt: 1_500, names: ["Lena", "Omid", "Sara"], selfName: "Sara")))
        XCTAssertFalse(tracker.heartbeat(at: 11_000).contains { if case .participants = $0 { return true } else { return false } })
        XCTAssertTrue(tracker.heartbeat(at: 11_500).contains(.participants(observedAt: 11_500, names: ["Lena", "Omid", "Sara"], selfName: "Sara")))
    }

    func testEncodesEventsInTheContractShape() throws {
        let encoder = JSONEncoder()
        encoder.outputFormatting = .sortedKeys
        let speakers = try encoder.encode(SpeakerObservationEvent.activeSpeakers(observedAt: 1_764_000_000_123, names: ["Sara"], confidence: 0.876))
        XCTAssertEqual(String(decoding: speakers, as: UTF8.self), #"{"confidence":0.88,"names":["Sara"],"observedAt":1764000000123,"type":"ACTIVE_SPEAKERS"}"#)
        let participants = try encoder.encode(SpeakerObservationEvent.participants(observedAt: 5, names: [], selfName: nil))
        XCTAssertEqual(String(decoding: participants, as: UTF8.self), #"{"names":[],"observedAt":5,"selfName":null,"type":"PARTICIPANTS"}"#)
    }
}
