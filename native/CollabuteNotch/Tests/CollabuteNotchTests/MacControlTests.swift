import XCTest
@testable import CollabuteNotch

final class MacControlTests: XCTestCase {
    func testReadsAnAxLineWithItsArguments() {
        let line = #"{"type":"ax","ax":{"id":"ax-3","op":"click","x":120.5,"y":40,"button":"right","count":2,"path":["File","New Window"],"activate":true}}"#
        let request = AXRequest(line: line)
        XCTAssertEqual(request?.id, "ax-3")
        XCTAssertEqual(request?.op, "click")
        XCTAssertEqual(request?.double("x"), 120.5)
        XCTAssertEqual(request?.int("y"), 40)
        XCTAssertEqual(request?.string("button"), "right")
        XCTAssertEqual(request?.int("count"), 2)
        XCTAssertEqual(request?.strings("path"), ["File", "New Window"])
        XCTAssertTrue(request?.bool("activate") ?? false)
        XCTAssertFalse(request?.bool("missing") ?? true)
    }

    func testKeepsTheOriginalOpsArguments() {
        let request = AXRequest(line: #"{"type":"ax","ax":{"id":"r1","op":"tree","app":"Safari","maxNodes":200,"ref":"e4","value":""}}"#)
        XCTAssertEqual(request?.app, "Safari")
        XCTAssertEqual(request?.maxNodes, 200)
        XCTAssertEqual(request?.ref, "e4")
        // An empty value still clears a field.
        XCTAssertEqual(request?.value, "")
    }

    func testLeavesOtherMessagesToTheDrawingSide() {
        XCTAssertNil(AXRequest(line: #"{"type":"state","state":{"kind":"idle"}}"#))
        XCTAssertNil(AXRequest(line: #"{"type":"surface","surface":{"title":"\"ax\""}}"#))
        XCTAssertNil(AXRequest(line: #"{"type":"ax","ax":{"op":"tree"}}"#))
        XCTAssertNil(AXRequest(line: "not json \"ax\""))
        XCTAssertNotNil(decodeInbound(#"{"type":"state","state":{"kind":"idle"}}"#))
    }

    func testScreenshotsKeepTheirPixelsUpTo1440() {
        // A 1280×800-point window on a 2x display is 2560×1600 pixels: shrunk to 1440 wide.
        let retina = screenshotSize(points: CGSize(width: 1280, height: 800), pixelsPerPoint: 2, maxLongSide: 1440)
        XCTAssertEqual(retina.width, 1440)
        XCTAssertEqual(retina.height, 900)
        // Small enough already: left as it is.
        let small = screenshotSize(points: CGSize(width: 600, height: 400), pixelsPerPoint: 2, maxLongSide: 1440)
        XCTAssertEqual(small.width, 1200)
        XCTAssertEqual(small.height, 800)
        // Tall windows shrink by their height.
        let tall = screenshotSize(points: CGSize(width: 400, height: 1600), pixelsPerPoint: 1, maxLongSide: 1440)
        XCTAssertEqual(tall.width, 360)
        XCTAssertEqual(tall.height, 1440)
    }
}
