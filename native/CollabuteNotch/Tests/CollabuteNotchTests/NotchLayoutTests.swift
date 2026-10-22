import XCTest
@testable import CollabuteNotch

final class NotchLayoutTests: XCTestCase {
    private let hardware = NotchGeometry(width: 185, height: 32, isHardware: true)

    func testIdleMatchesTheHardwareNotch() {
        let l = NotchLayout.make(for: .idle, geometry: hardware, runningJobs: 0)
        XCTAssertEqual(l.width, 185)
        XCTAssertEqual(l.height, 32)
        XCTAssertTrue(l.visible)
    }

    func testIdleIsHiddenWithoutANotch() {
        let l = NotchLayout.make(for: .idle, geometry: .fallback, runningJobs: 0)
        XCTAssertFalse(l.visible)
    }

    func testRunningJobsWidenIdleEvenWithoutANotch() {
        let l = NotchLayout.make(for: .idle, geometry: .fallback, runningJobs: 2)
        XCTAssertTrue(l.visible)
        XCTAssertGreaterThan(l.width, NotchGeometry.fallback.width)
    }

    func testDictatingGrowsSidewaysThenDownForACaption() {
        let bare = NotchLayout.make(for: NotchState(kind: .dictating), geometry: hardware, runningJobs: 0)
        XCTAssertGreaterThan(bare.width, hardware.width)
        XCTAssertEqual(bare.height, hardware.height)

        let captioned = NotchLayout.make(
            for: NotchState(kind: .dictating, caption: "hello there"), geometry: hardware, runningJobs: 0
        )
        XCTAssertGreaterThan(captioned.height, hardware.height)
    }

    func testEarsFillTheSpaceBesideTheNotch() {
        let l = NotchLayout.make(for: NotchState(kind: .agentListening), geometry: hardware, runningJobs: 0)
        XCTAssertEqual(l.earWidth * 2 + hardware.width, l.width, accuracy: 0.001)
        XCTAssertGreaterThanOrEqual(l.width, 360)
    }

    func testDecodesStateMessages() {
        let message = decodeInbound(#"{"type":"state","state":{"kind":"speaking","title":"Sent","detail":"Ali has it"}}"#)
        XCTAssertEqual(message?.state?.kind, .speaking)
        XCTAssertEqual(message?.state?.title, "Sent")
        XCTAssertNil(decodeInbound("not json"))
    }
}
