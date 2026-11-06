import XCTest
@testable import CollabuteNotch

final class NotchLayoutTests: XCTestCase {
    private let hardware = NotchGeometry(width: 185, height: 32, isHardware: true)

    func testIdleMatchesTheHardwareNotch() {
        let l = NotchLayout.make(for: .idle, geometry: hardware, runningJobs: 0)
        XCTAssertEqual(l.width, 185)
        XCTAssertFalse(l.hasBody)
        XCTAssertTrue(l.visible)
    }

    func testIdleIsHiddenWithoutANotch() {
        let l = NotchLayout.make(for: .idle, geometry: .fallback, runningJobs: 0)
        XCTAssertFalse(l.visible)
    }

    func testRunningJobsWidenIdleOnAHardwareNotch() {
        let l = NotchLayout.make(for: .idle, geometry: hardware, runningJobs: 2)
        XCTAssertTrue(l.visible)
        XCTAssertGreaterThan(l.width, hardware.width)
    }

    func testRunningJobsDrawNothingWithoutANotch() {
        let l = NotchLayout.make(for: .idle, geometry: .fallback, runningJobs: 2)
        XCTAssertFalse(l.visible)
    }

    func testCardsFloatWithoutANotch() {
        let states = [
            NotchState(kind: .dictating),
            NotchState(kind: .dictating, caption: "hello there"),
            NotchState(kind: .agentListening),
            NotchState(kind: .working),
            NotchState(kind: .speaking),
            NotchState(kind: .notice),
        ]
        for state in states {
            let l = NotchLayout.make(for: state, geometry: .fallback, runningJobs: 0)
            XCTAssertTrue(l.visible)
            XCTAssertFalse(l.attached)
            XCTAssertEqual(l.flare, 0)
            XCTAssertTrue(NotchLayout.make(for: state, geometry: hardware, runningJobs: 0).attached)
        }
    }

    func testBareDictationIsACapsuleWithoutANotch() {
        let l = NotchLayout.make(for: NotchState(kind: .dictating), geometry: .fallback, runningJobs: 0)
        XCTAssertEqual(l.bottomRadius, NotchGeometry.fallback.height / 2)
    }

    func testTrayFloatsWithoutANotch() {
        let l = NotchLayout.make(for: .idle, geometry: .fallback, runningJobs: 1, tray: true)
        XCTAssertTrue(l.visible)
        XCTAssertTrue(l.hasBody)
        XCTAssertFalse(l.attached)
    }

    func testIndicatorNeedsAScreenWithoutANotchAndAnActiveJob() {
        let running = JobItem(id: "a", title: "Book a room", status: .running)
        let done = JobItem(id: "b", title: "Digest", status: .done)
        XCTAssertNil(JobsIndicator.make(jobs: [running], runningJobs: 1, hasScreenWithoutNotch: false))
        XCTAssertNil(JobsIndicator.make(jobs: [done], runningJobs: 0, hasScreenWithoutNotch: true))
        XCTAssertEqual(
            JobsIndicator.make(jobs: [running, done], runningJobs: 1, hasScreenWithoutNotch: true),
            JobsIndicator(active: 1, needsYou: false)
        )
    }

    func testIndicatorFlagsAJobThatNeedsYou() {
        let waiting = JobItem(id: "a", title: "Book a room", status: .needsYou)
        let indicator = JobsIndicator.make(jobs: [waiting], runningJobs: 0, hasScreenWithoutNotch: true)
        XCTAssertEqual(indicator, JobsIndicator(active: 1, needsYou: true))
    }

    @MainActor
    func testATrayCantOpenOverALiveCard() throws {
        let model = NotchModel()
        model.animates = false
        XCTAssertFalse(model.canOpenTray, "no jobs to show")
        model.apply(try XCTUnwrap(decodeInbound(#"{"type":"jobs","running":1,"items":[{"id":"a","title":"T","status":"running"}]}"#)))
        XCTAssertTrue(model.canOpenTray)
        model.apply(try XCTUnwrap(decodeInbound(#"{"type":"state","state":{"kind":"speaking","title":"Book it?"}}"#)))
        XCTAssertFalse(model.canOpenTray, "the panel must stay on the card's screen")
    }

    @MainActor
    func testTrayFromTheMenuBarStaysUntilClosed() {
        let model = NotchModel()
        model.animates = false
        model.toggleTray()
        XCTAssertFalse(model.trayOpen, "nothing to show without jobs")

        let jobs = #"{"type":"jobs","running":1,"items":[{"id":"a","title":"Book a room","status":"running"}]}"#
        model.apply(decodeInbound(jobs)!)
        model.toggleTray()
        XCTAssertTrue(model.showsTray)
        XCTAssertTrue(model.trayPinned)

        model.toggleTray()
        XCTAssertFalse(model.trayOpen)
        XCTAssertFalse(model.trayPinned)
    }

    @MainActor
    func testTrayFromTheMenuBarClosesWhenFlowWakes() {
        let model = NotchModel()
        model.animates = false
        let jobs = #"{"type":"jobs","running":1,"items":[{"id":"a","title":"Book a room","status":"running"}]}"#
        model.apply(decodeInbound(jobs)!)
        model.toggleTray()
        model.apply(decodeInbound(#"{"type":"state","state":{"kind":"agentListening"}}"#)!)
        XCTAssertFalse(model.trayOpen)
        XCTAssertFalse(model.trayPinned)
    }

    func testDictatingGrowsSidewaysThenDownForACaption() {
        let bare = NotchLayout.make(for: NotchState(kind: .dictating), geometry: hardware, runningJobs: 0)
        XCTAssertGreaterThan(bare.width, hardware.width)
        XCTAssertFalse(bare.hasBody)

        let captioned = NotchLayout.make(
            for: NotchState(kind: .dictating, caption: "hello there"), geometry: hardware, runningJobs: 0
        )
        XCTAssertTrue(captioned.hasBody)
    }

    func testEarsFillTheSpaceBesideTheNotch() {
        let l = NotchLayout.make(for: NotchState(kind: .agentListening), geometry: hardware, runningJobs: 0)
        XCTAssertEqual(l.earWidth * 2 + hardware.width, l.width, accuracy: 0.001)
        XCTAssertGreaterThanOrEqual(l.width, 360)
    }

    func testAgentStatesShareOneWidth() {
        let widths = [NotchState.Kind.agentListening, .working, .speaking, .notice].map {
            NotchLayout.make(for: NotchState(kind: $0), geometry: hardware, runningJobs: 0).width
        }
        XCTAssertEqual(Set(widths).count, 1)
    }

    func testDecodesCardActions() {
        let message = decodeInbound(
            #"{"type":"state","state":{"kind":"speaking","title":"Connect Linear","actions":[{"id":"connect","label":"Connect","style":"primary"}]}}"#
        )
        XCTAssertEqual(message?.state?.actions?.first?.id, "connect")
        XCTAssertEqual(message?.state?.actions?.first?.style, .primary)
        XCTAssertTrue(message?.state?.hasActions ?? false)
    }

    func testDecodesStateMessages() {
        let message = decodeInbound(#"{"type":"state","state":{"kind":"speaking","title":"Sent","detail":"Ali has it"}}"#)
        XCTAssertEqual(message?.state?.kind, .speaking)
        XCTAssertEqual(message?.state?.title, "Sent")
        XCTAssertNil(decodeInbound("not json"))
    }

    func testTrayOpensAsACardOverARestingNotch() {
        let closed = NotchLayout.make(for: .idle, geometry: hardware, runningJobs: 1)
        let open = NotchLayout.make(for: .idle, geometry: hardware, runningJobs: 1, tray: true)
        XCTAssertFalse(closed.hasBody)
        XCTAssertTrue(open.hasBody)
        XCTAssertEqual(open.width, NotchLayout.make(for: NotchState(kind: .speaking), geometry: hardware, runningJobs: 0).width)
    }

    func testDecodesJobs() {
        let message = decodeInbound(
            #"{"type":"jobs","running":1,"items":[{"id":"j1","title":"Book a room","status":"needs_you","detail":"Book it?"}]}"#
        )
        XCTAssertEqual(message?.items?.first?.status, .needsYou)
        XCTAssertEqual(message?.items?.first?.isActive, true)
    }

    func testHeadsetNamesCountAsHeadphones() {
        XCTAssertTrue(AudioRouteWatch.isHeadphoneName("AirPods Pro"))
        XCTAssertTrue(AudioRouteWatch.isHeadphoneName("Jabra USB Headset"))
        XCTAssertFalse(AudioRouteWatch.isHeadphoneName("MacBook Pro Speakers"))
        XCTAssertFalse(AudioRouteWatch.isHeadphoneName("LG UltraFine Display Audio"))
    }

    func testClickPicksTheSmallestTargetUnderThePointer() {
        let frames: [String: CGRect] = [
            "open:j1": CGRect(x: 0, y: 0, width: 360, height: 40),
            "approve:j1": CGRect(x: 280, y: 8, width: 70, height: 22),
        ]
        XCTAssertEqual(clickTarget(at: CGPoint(x: 300, y: 18), in: frames), "approve:j1")
        XCTAssertEqual(clickTarget(at: CGPoint(x: 40, y: 18), in: frames), "open:j1")
        XCTAssertNil(clickTarget(at: CGPoint(x: 500, y: 18), in: frames))
    }
}
