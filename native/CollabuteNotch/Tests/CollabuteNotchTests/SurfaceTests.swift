import AppKit
import XCTest
@testable import CollabuteNotch

@MainActor
final class SurfaceTests: XCTestCase {
    private var fixtures: URL {
        URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Fixtures/surfaces", isDirectory: true)
    }

    private func surface(_ name: String) throws -> FlowSurface {
        try XCTUnwrap(Snapshot.surfaceMessage(named: name, in: fixtures)?.surface, name)
    }

    private func message(_ name: String) throws -> InboundMessage {
        try XCTUnwrap(Snapshot.surfaceMessage(named: name, in: fixtures), name)
    }

    private func state(_ json: String) throws -> InboundMessage {
        try XCTUnwrap(decodeInbound(#"{"type":"state","state":\#(json)}"#))
    }

    private func quietModel() -> NotchModel {
        let model = NotchModel()
        model.animates = false
        return model
    }

    // MARK: Decoding

    func testEveryFixtureDecodesToItsTemplate() throws {
        let files = try FileManager.default.contentsOfDirectory(at: fixtures, includingPropertiesForKeys: nil)
        let names = files.filter { $0.pathExtension == "json" }.map { $0.deletingPathExtension().lastPathComponent }
        XCTAssertGreaterThanOrEqual(names.count, 12)
        for name in names where name != "unknown-template" {
            XCTAssertNotEqual(try surface(name).content, .fallback, "\(name) should draw its template")
        }
    }

    func testADraftWithoutASubjectOrWordsStillDrawsTheLetter() throws {
        guard case .letter(let noSubject) = try surface("letter-no-subject").content else {
            return XCTFail("letter-no-subject should draw a letter")
        }
        XCTAssertNil(noSubject.shownSubject)
        XCTAssertTrue(noSubject.hasBody)

        guard case .letter(let empty) = try surface("letter-empty").content else {
            return XCTFail("letter-empty should draw a letter")
        }
        XCTAssertNil(empty.shownSubject)
        XCTAssertFalse(empty.hasBody)
        XCTAssertTrue(empty.to.isEmpty)
        XCTAssertEqual(empty.cc?.count, 1)
    }

    func testALetterCanGoToBccOnly() throws {
        guard case .letter(let letter) = try surface("letter-bcc-only").content else {
            return XCTFail("letter-bcc-only should draw a letter")
        }
        XCTAssertTrue(letter.to.isEmpty)
        XCTAssertEqual(letter.bcc?.count, 2)
    }

    func testALetterToNobodyDrawsTheFallback() {
        let line = #"{"type":"surface","surface":{"id":"s","template":"letter","fallback":{"title":"T"},"data":{"to":[],"cc":[],"subject":"S","body":"B"}}}"#
        XCTAssertEqual(decodeInbound(line)?.surface?.content, .fallback)
    }

    func testTheHelpersOwnWordsComeWithTheSurfaceAndStay() throws {
        let model = quietModel()
        XCTAssertEqual(model.strings, .english)
        let line = #"{"type":"surface","surface":{"id":"s","template":"letter","fallback":{"title":"T"},"data":{"cc":[{"address":"a@b.co"}],"subject":"","body":""}},"strings":{"to":"به","cc":"رونوشت","bcc":"رونوشت مخفی","listening":"در حال گوش دادن…","working":""}}"#
        model.apply(try XCTUnwrap(decodeInbound(line)))
        XCTAssertNotNil(model.surface)
        XCTAssertEqual(model.strings.cc, "رونوشت")
        XCTAssertEqual(model.strings.bcc, "رونوشت مخفی")
        XCTAssertEqual(model.strings.listening, "در حال گوش دادن…")
        // Empty falls back to English.
        XCTAssertEqual(model.strings.working, "Working…")
        // A clear without words keeps the last ones.
        model.apply(try XCTUnwrap(decodeInbound(#"{"type":"surface"}"#)))
        XCTAssertEqual(model.strings.cc, "رونوشت")
    }

    func testBadWordsNeverCostTheSurface() throws {
        let line = #"{"type":"surface","surface":{"id":"s","template":"letter","fallback":{"title":"T"},"data":{"to":[{"address":"a@b.co"}],"subject":"S","body":"B"}},"strings":{"cc":3}}"#
        let message = try XCTUnwrap(decodeInbound(line))
        XCTAssertNotNil(message.surface)
        XCTAssertEqual(message.strings?.cc, "Cc")
    }

    func testUnknownTemplateDrawsItsFallback() throws {
        let surface = try surface("unknown-template")
        XCTAssertEqual(surface.content, .fallback)
        XCTAssertEqual(surface.fallback.title, "Flow has something to show you")
    }

    func testDataThatDoesntFitDrawsTheFallback() {
        let line = #"{"type":"surface","surface":{"id":"s","template":"letter","data":{"subject":"No recipients"},"fallback":{"title":"Plain"}}}"#
        XCTAssertEqual(decodeInbound(line)?.surface?.content, .fallback)
    }

    func testUnknownEnumValuesKeepTheSurface() {
        let line = ##"{"type":"surface","surface":{"id":"s","template":"x","size":"huge","state":"dancing","accent":"#ff0000","fallback":{"title":"T"}}}"##
        let surface = decodeInbound(line)?.surface
        XCTAssertEqual(surface?.size, .card)
        XCTAssertEqual(surface?.phase, .waiting)
        XCTAssertEqual(surface?.accent, .auto)
    }

    func testASurfaceWithNoFallbackIsDropped() {
        XCTAssertNil(decodeInbound(#"{"type":"surface","surface":{"id":"s","template":"letter"}}"#))
    }

    func testActionsCarryOnlyWhatTheHelperNeeds() throws {
        let surface = try surface("letter")
        let send = try XCTUnwrap(surface.actions.first { $0.id == "confirm" })
        XCTAssertEqual(surface.clickId(send), "surface:srf_letter:1:confirm")
        XCTAssertEqual(surface.dismissId, "surface:srf_letter:1:dismiss")
    }

    func testRightToLeftComesFromTheWords() throws {
        XCTAssertTrue(try surface("letter-persian").isRightToLeft)
        XCTAssertFalse(try surface("letter").isRightToLeft)
        XCTAssertFalse(try surface("ledger").isRightToLeft)
    }

    // MARK: Model

    func testASurfaceOutlastsTheSpeech() throws {
        let model = quietModel()
        model.apply(try state(#"{"kind":"speaking","title":"Here's the draft"}"#))
        model.apply(try message("letter"))
        model.apply(try state(#"{"kind":"idle"}"#))
        XCTAssertTrue(model.showsSurface)
    }

    func testDictationHidesASurfaceAndBringsItBack() throws {
        let model = quietModel()
        model.apply(try message("letter"))
        model.apply(try state(#"{"kind":"dictating"}"#))
        XCTAssertFalse(model.showsSurface)
        model.apply(try state(#"{"kind":"idle"}"#))
        XCTAssertTrue(model.showsSurface)
    }

    func testANewerRevisionMarksWhatChanged() throws {
        let model = quietModel()
        model.apply(try message("letter"))
        XCTAssertTrue(model.surfaceChanges.isEmpty)
        model.apply(try message("letter-revised"))
        XCTAssertEqual(model.surface?.revision, 2)
        XCTAssertFalse(model.surfaceChanges.isEmpty)
    }

    func testAPressNeverCarriesOverToANewRevision() throws {
        let model = quietModel()
        model.apply(try message("letter"))
        let first = try XCTUnwrap(model.surface)
        model.pressedAction = first.clickId(try XCTUnwrap(first.actions.last))
        model.apply(try message("letter-revised"))
        XCTAssertNil(model.pressedAction)
        let second = try XCTUnwrap(model.surface)
        XCTAssertNotEqual(second.clickId(try XCTUnwrap(second.actions.last)), first.clickId(try XCTUnwrap(first.actions.last)))
    }

    func testReservedIdsCantBeASurfacesOwnButton() {
        let line = #"{"type":"surface","surface":{"id":"s","template":"letter","fallback":{"title":"T"},"data":{"to":[{"address":"a@b.co"}],"subject":"S","body":"B"},"actions":[{"id":"dismiss","label":"Send","kind":"confirm"},{"id":"flow","label":"Go","kind":"confirm"},{"id":"ok","label":"Okay"}]}}"#
        XCTAssertEqual(decodeInbound(line)?.surface?.actions.map(\.id), ["ok"])
    }

    func testOneBadButtonDoesntCostTheOthers() {
        let line = #"{"type":"surface","surface":{"id":"s","template":"x","fallback":{"title":"T"},"actions":[{"id":"a","label":"Bad","style":"loud"},{"id":"b","label":"Good"}]}}"#
        XCTAssertEqual(decodeInbound(line)?.surface?.actions.map(\.id), ["b"])
    }

    func testAFallbackNeverOffersAnApproval() {
        let line = #"{"type":"surface","surface":{"id":"s","template":"letter","fallback":{"title":"T"},"data":{"subject":"missing recipients"},"actions":[{"id":"confirm","label":"Send","kind":"confirm"},{"id":"no","label":"Close","kind":"dismiss"}]}}"#
        let surface = decodeInbound(line)?.surface
        XCTAssertEqual(surface?.content, .fallback)
        XCTAssertEqual(surface?.drawnActions.map(\.id), ["no"])
    }

    func testANoticeOrACardWithButtonsGoesInFrontOfASurface() throws {
        let model = quietModel()
        model.apply(try message("letter"))
        model.apply(try state(#"{"kind":"notice","title":"Couldn't reach Collabute"}"#))
        XCTAssertFalse(model.showsSurface)
        model.apply(try state(#"{"kind":"speaking","title":"Connect?","actions":[{"id":"connect","label":"Connect"}]}"#))
        XCTAssertFalse(model.showsSurface)
        model.apply(try state(#"{"kind":"speaking","title":"Here it is","actions":[{"id":"stop","label":"Stop"}]}"#))
        XCTAssertTrue(model.showsSurface)
    }

    func testInvisibleCharactersNeverReachTheScreen() {
        let recipient = LetterData.Recipient(name: nil, address: "ali\u{202E}oc.dniwhtron@\u{200F}x\u{200B}.\u{FEFF}co")
        XCTAssertEqual(recipient.shownAddress, "alioc.dniwhtron@x.co")
    }

    func testALookalikeDomainIsFlagged() {
        XCTAssertTrue(LetterData.Recipient(name: nil, address: "ali@\u{0430}pple.com").hasLookalikeDomain)
        XCTAssertFalse(LetterData.Recipient(name: nil, address: "ali@apple.com").hasLookalikeDomain)
    }

    func testAnIdWithAColonCantBeAButton() {
        let line = #"{"type":"surface","surface":{"id":"s","template":"x","fallback":{"title":"T"},"actions":[{"id":"a:b","label":"Bad"},{"id":"ok","label":"Good"}]}}"#
        XCTAssertEqual(decodeInbound(line)?.surface?.actions.map(\.id), ["ok"])
    }

    func testAPressOnACardInFrontIsLeftAlone() throws {
        let model = quietModel()
        model.apply(try message("letter"))
        model.pressedAction = "connect"
        model.apply(try message("letter-revised"))
        XCTAssertEqual(model.pressedAction, "connect")
    }

    func testAPersianLetterWithAnEnglishSubjectReadsRightToLeft() {
        let line = #"{"type":"surface","surface":{"id":"s","template":"letter","fallback":{"title":"T"},"data":{"to":[{"address":"a@b.co"}],"subject":"Re: deck","body":"سلام علی"}}}"#
        XCTAssertEqual(decodeInbound(line)?.surface?.isRightToLeft, true)
    }

    func testAHugeRevisionSkipsTheDiffRatherThanStall() {
        let words = String(repeating: "word ", count: 1_100)
        XCTAssertTrue(WordDiff.changedRanges(old: words, new: words + "more").isEmpty)
    }

    func testAnOlderRevisionIsIgnored() throws {
        let model = quietModel()
        model.apply(try message("letter-revised"))
        model.apply(try message("letter"))
        XCTAssertEqual(model.surface?.revision, 2)
    }

    func testASurfaceMessageWithoutOneClearsIt() throws {
        let model = quietModel()
        model.apply(try message("letter"))
        model.apply(try XCTUnwrap(decodeInbound(#"{"type":"surface"}"#)))
        XCTAssertNil(model.surface)
    }

    func testASurfaceTakesOverFromTheTray() throws {
        let model = quietModel()
        model.apply(try XCTUnwrap(decodeInbound(#"{"type":"jobs","running":1,"items":[{"id":"a","title":"T","status":"running"}]}"#)))
        model.setTrayOpen(true)
        XCTAssertTrue(model.showsTray)
        model.apply(try message("letter"))
        XCTAssertFalse(model.showsTray)
        XCTAssertFalse(model.canOpenTray, "the menu bar can't move a surface to another screen")
    }

    func testASurfaceWakesTheNotch() throws {
        let model = quietModel()
        var woke = 0
        model.onWake = { woke += 1 }
        model.apply(try message("letter"))
        model.apply(try message("letter-revised"))
        XCTAssertEqual(woke, 1)
    }

    func testTheCornerButtonAndFlowsMarkBothClose() throws {
        let surface = try surface("letter")
        XCTAssertEqual(surface.closingReport(for: surface.dismissId), surface.dismissId)
        XCTAssertEqual(surface.closingReport(for: surface.flowMarkId), surface.dismissId)
    }

    func testADismissButtonClosesAndReportsItself() throws {
        let surface = try surface("unknown-template")
        let okay = try XCTUnwrap(surface.actions.first)
        XCTAssertEqual(surface.closingReport(for: surface.clickId(okay)), surface.clickId(okay))
    }

    func testSendNeverClosesInTheHelper() throws {
        let surface = try surface("letter")
        for action in surface.actions {
            XCTAssertNil(surface.closingReport(for: surface.clickId(action)), action.id)
        }
    }

    func testClosingClearsTheSurfaceAndLetsFlowCarryOn() throws {
        let model = quietModel()
        var closed = 0
        model.onSurfaceClosed = { closed += 1 }
        model.apply(try state(#"{"kind":"speaking","title":"Here's the draft"}"#))
        model.apply(try message("letter"))
        model.closeSurface()
        XCTAssertNil(model.surface)
        XCTAssertFalse(model.showsSurface)
        XCTAssertEqual(model.state.kind, .speaking)
        XCTAssertEqual(closed, 1)
    }

    func testAClosedSurfaceCanComeBack() throws {
        let model = quietModel()
        model.apply(try message("letter"))
        model.closeSurface()
        model.apply(try message("letter"))
        XCTAssertTrue(model.showsSurface)
    }

    // MARK: Layout

    func testCardsKeepTheCardWidthAndSheetsGoWider() {
        let g = NotchGeometry(width: 185, height: 32, isHardware: true)
        let idle = NotchState(kind: .idle)
        XCTAssertEqual(NotchLayout.make(for: idle, geometry: g, runningJobs: 0, surface: .card).width, NotchLayout.cardWidth)
        let sheet = NotchLayout.make(for: idle, geometry: g, runningJobs: 0, surface: .sheet)
        XCTAssertEqual(sheet.width, NotchLayout.sheetWidth)
        XCTAssertEqual(sheet.bottomRadius, NotchLayout.sheetRadius)
        XCTAssertTrue(sheet.hasBody)
    }

    func testASurfaceDrawsOnAScreenWithoutANotch() {
        let layout = NotchLayout.make(for: NotchState(kind: .idle), geometry: .fallback, runningJobs: 0, surface: .card)
        XCTAssertTrue(layout.visible)
        XCTAssertFalse(layout.attached)
    }

    func testAShortScreenGetsAShorterPanel() {
        XCTAssertEqual(NotchController.canvasSize(screenHeight: 1117).height, NotchController.canvas.height)
        XCTAssertEqual(NotchController.canvasSize(screenHeight: 600).height, 560)
    }

    // MARK: Helpers

    func testChangedWordsRunTogether() {
        let old = "The deck is ready before Friday"
        let new = "Good news, the deck is ready before Thursday"
        let changed = WordDiff.changedRanges(old: old, new: new).map { String(new[$0]) }
        XCTAssertEqual(changed, ["Good news, the", "Thursday"])
    }

    func testARunStopsAtALineBreak() {
        let changed = WordDiff.changedRanges(old: "a", new: "a one\ntwo").map { "a one\ntwo"[$0] }
        XCTAssertEqual(changed.map(String.init), ["one", "two"])
    }

    func testNoChangeMarksNothing() {
        XCTAssertTrue(WordDiff.changedRanges(old: "same words", new: "same words").isEmpty)
    }

    func testCentsSplitFromTheWhole() {
        XCTAssertEqual(HeroAmount.split("$12,480.52").whole, "$12,480")
        XCTAssertEqual(HeroAmount.split("$12,480.52").cents, ".52")
        XCTAssertEqual(HeroAmount.split("12.480,52 €").cents, "")
        XCTAssertEqual(HeroAmount.split("$1,204").cents, "")
    }

    func testAProductPhotoGivesItsOwnColourNotItsWhiteBackground() throws {
        let image = try XCTUnwrap(NSImage(contentsOf: fixtures.appendingPathComponent("product-bottle.jpg")))
        let (red, green, blue) = try XCTUnwrap(SurfaceImages.dominantColour(of: image))
        XCTAssertGreaterThan(red, green + 0.3)
        XCTAssertGreaterThan(red, blue + 0.3)
    }

    func testAColourlessImageGivesNoAccent() throws {
        let image = NSImage(size: NSSize(width: 8, height: 8), flipped: false) { rect in
            NSColor(white: 0.97, alpha: 1).setFill()
            rect.fill()
            return true
        }
        XCTAssertNil(SurfaceImages.dominantColour(of: image))
    }
}
