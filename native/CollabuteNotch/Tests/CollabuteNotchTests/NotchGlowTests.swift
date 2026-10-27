import XCTest
@testable import CollabuteNotch

final class NotchGlowTests: XCTestCase {
    func testEachStateGetsItsGlow() {
        XCTAssertEqual(GlowMode.for(.dictating), .dictation)
        XCTAssertEqual(GlowMode.for(.agentListening), .listening)
        XCTAssertEqual(GlowMode.for(.working), .working)
        XCTAssertEqual(GlowMode.for(.speaking), .speaking)
        for kind in [NotchState.Kind.idle, .finishing, .notice] {
            XCTAssertEqual(GlowMode.for(kind), .off)
        }
    }

    @available(macOS 14.0, *)
    func testTheWorkingBeamGathersThenSweeps() {
        let clock = SweepClock()
        let start = Date()
        clock.enter(.working)
        XCTAssertLessThan(clock.motion(now: start).gather, 0.05)
        let gathered = clock.motion(now: start.addingTimeInterval(0.6))
        XCTAssertEqual(gathered.gather, 1, accuracy: 0.001)
        // It moves across over the next second.
        let later = clock.motion(now: start.addingTimeInterval(1.25))
        XCTAssertGreaterThan(abs(later.offset - gathered.offset), 0.3)
        // Going off keeps the last look while the glow fades out.
        clock.enter(.off)
        XCTAssertEqual(clock.lastMode, .working)
    }

    @MainActor
    func testTheLiveLevelSettlesWhenUpdatesStop() async throws {
        let meter = LevelMeter()
        meter.push(0.5)
        XCTAssertEqual(meter.live, 0.5, accuracy: 0.001)
        try await Task.sleep(nanoseconds: 300_000_000)
        XCTAssertEqual(meter.live, 0)
    }
}
