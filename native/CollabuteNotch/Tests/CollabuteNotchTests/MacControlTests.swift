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

    func testCarriesTheCallersSession() {
        XCTAssertEqual(AXRequest(line: #"{"type":"ax","ax":{"id":"r1","op":"read","session":"run-7"}}"#)?.session, "run-7")
        // The agents' `tree` doesn't say: it gets the shared default.
        XCTAssertEqual(AXRequest(line: #"{"type":"ax","ax":{"id":"r2","op":"tree","app":"Notes"}}"#)?.session, "")
    }

    func testMenuTitlesMatchExactlyApartFromCaseAndATrailingEllipsis() {
        XCTAssertEqual(AXBridge.menuKey("Save As…"), AXBridge.menuKey("save as"))
        XCTAssertEqual(AXBridge.menuKey("Export..."), "export")
        XCTAssertEqual(AXBridge.menuKey(" New Window "), "new window")
        // Only a trailing ellipsis goes; a prefix is never enough.
        XCTAssertNotEqual(AXBridge.menuKey("Delete All"), AXBridge.menuKey("Delete"))
        XCTAssertEqual(AXBridge.menuKey("…Open"), "…open")
    }

    func testAppNamesCompareWithoutCaseOrDotApp() {
        XCTAssertEqual(AXBridge.appKey("Safari.app"), "safari")
        XCTAssertEqual(AXBridge.appKey("  Google Chrome "), "google chrome")
    }

    func testOnlyTextFieldsAndEditableWebContentTakeText() {
        for role in ["AXTextField", "AXTextArea", "AXComboBox", "AXSearchField"] {
            XCTAssertTrue(AXBridge.takesText(role: role, subrole: "", editableAncestor: false))
        }
        XCTAssertTrue(AXBridge.takesText(role: "AXGroup", subrole: "", editableAncestor: true))
        XCTAssertTrue(AXBridge.takesText(role: "AXButton", subrole: "AXSearchField", editableAncestor: false))
        for role in ["AXButton", "AXRow", "AXList", "AXWebArea", ""] {
            XCTAssertFalse(AXBridge.takesText(role: role, subrole: "", editableAncestor: false))
        }
    }

    func testStrokesCarryWhetherTheyNeedATextField() {
        let parsed = AXBridge.parseStrokes([
            ["keyCode": 48, "flags": 0],
            ["keyCode": 51, "flags": 0, "editable": true],
        ])
        XCTAssertEqual(parsed?.map { $0.0 }, [48, 51])
        XCTAssertEqual(parsed?.map { $0.2 }, [false, true])
        XCTAssertNil(AXBridge.parseStrokes([["keyCode": 200]]))
        XCTAssertNil(AXBridge.parseStrokes([["flags": 0]]))
    }

    func testMenuItemsKnowTheirPathFromTheMenuBar() {
        XCTAssertEqual(AXBridge.menuTitles([
            ("AXMenuItem", "New Terminal at Folder"),
            ("AXMenu", ""),
            ("AXMenuItem", "Services"),
            ("AXMenu", ""),
            ("AXMenuBarItem", "Finder"),
            ("AXMenuBar", ""),
        ]), ["Finder", "Services", "New Terminal at Folder"])
        // A context menu: no menu bar above it.
        XCTAssertEqual(AXBridge.menuTitles([
            ("AXMenuItem", "Terminal"),
            ("AXMenu", ""),
            ("AXMenuItem", "Open With"),
            ("AXMenu", ""),
            ("AXWindow", "Downloads"),
        ]), ["Open With", "Terminal"])
    }

    func testPermissionButtonsAreKnown() {
        for label in ["Allow", "Always allow", "Yes, proceed", "Don’t ask again", "Run", "OK", "Bypass permissions", "Full access"] {
            XCTAssertTrue(AXBridge.isPermissionLabel(label), label)
        }
        // After a number, bullet or symbol, as terminal and webview prompts show them.
        for label in ["1 Yes", "1. Yes", "❯ Yes", "› 2. Yes, and don't ask again", "• Allow", "[Run]"] {
            XCTAssertTrue(AXBridge.isPermissionLabel(label), label)
        }
        for label in ["Send", "Cancel", "Running", "Okra", "Deny", "New chat", "3. No"] {
            XCTAssertFalse(AXBridge.isPermissionLabel(label), label)
        }
    }

    func testYesIsReadOnlyFromButtonsWithUnicodeWordEnds() {
        for label in ["Okänd", "Runå", "Yesö", "Trustée", "Yesterday"] {
            XCTAssertFalse(AXBridge.isPermissionLabel(label), label)
        }
        XCTAssertTrue(AXBridge.isPermissionLabel("Yes, and don't ask again"))
        // The same roles as BUTTON_ROLES in rails.ts.
        XCTAssertEqual(AXBridge.buttonRoles, ["AXButton", "AXMenuItem", "AXMenuButton", "AXPopUpButton", "AXCheckBox", "AXRadioButton", "AXLink"])
        XCTAssertFalse(AXBridge.buttonRoles.contains("AXStaticText"))
    }

    func testPromptScansStopAtTheirBudget() {
        let start = Date()
        var budget = AXBridge.ScanBudget(nodes: 2, seconds: 0.3, now: start)
        XCTAssertTrue(budget.spend(now: start))
        XCTAssertTrue(budget.spend(now: start))
        XCTAssertFalse(budget.spend(now: start))
        var timed = AXBridge.ScanBudget(nodes: 1_500, seconds: 0.3, now: start)
        XCTAssertTrue(timed.spend(now: start.addingTimeInterval(0.29)))
        XCTAssertFalse(timed.spend(now: start.addingTimeInterval(0.31)))
    }

    func testLegacyKeyFlagsNeverTrap() {
        XCTAssertEqual(AXBridge.keyFlags(nil), 0)
        XCTAssertEqual(AXBridge.keyFlags(1_048_576), 1_048_576)
        XCTAssertNil(AXBridge.keyFlags(-1))
        XCTAssertNil(AXBridge.keyFlags(.nan))
        XCTAssertNil(AXBridge.keyFlags(.infinity))
        XCTAssertNil(AXBridge.keyFlags(1e30))
        XCTAssertNil(AXBridge.keyFlags(1.5))
    }

    func testCancelledTokensAreRemembered() {
        let tokens = TokenSet()
        XCTAssertFalse(tokens.contains("t1"))
        tokens.insert("t1")
        XCTAssertTrue(tokens.contains("t1"))
        XCTAssertFalse(tokens.contains(nil))
        tokens.remove("t1")
        XCTAssertFalse(tokens.contains("t1"))
    }

    func testOnlyTheOldestCancelledTokensAreForgotten() {
        let tokens = TokenSet(limit: 3)
        for token in ["a", "b", "c", "d"] { tokens.insert(token) }
        XCTAssertFalse(tokens.contains("a"))
        XCTAssertTrue(tokens.contains("b"))
        XCTAssertTrue(tokens.contains("d"))
    }

    func testAppNamesAreNeverPaths() {
        XCTAssertTrue(AXBridge.isSafeAppName("Safari"))
        XCTAssertTrue(AXBridge.isSafeAppName("com.apple.Safari"))
        XCTAssertTrue(AXBridge.isSafeAppName("Safari.app"))
        XCTAssertFalse(AXBridge.isSafeAppName("../../tmp/evil"))
        XCTAssertFalse(AXBridge.isSafeAppName("/Applications/Utilities/Terminal"))
        XCTAssertFalse(AXBridge.isSafeAppName("a..b"))
        XCTAssertFalse(AXBridge.isSafeAppName(""))
        XCTAssertNil(AXBridge().appURL("../../../tmp/evil"))
    }

    func testPreviewBoxGrowsWithItsTextThenScrolls() {
        XCTAssertLessThan(PreviewBox.height(for: "fix the bug"), 40)
        XCTAssertGreaterThan(PreviewBox.height(for: "a\nb\nc"), PreviewBox.height(for: "a"))
        XCTAssertEqual(PreviewBox.height(for: String(repeating: "line\n", count: 200)), PreviewBox.maxHeight)
        XCTAssertEqual(PreviewBox.height(for: String(repeating: "x", count: 4_000)), PreviewBox.maxHeight)
    }

    func testKnowsPasswordManagers() {
        for bundle in ["com.1password.1password", "com.agilebits.onepassword7", "com.bitwarden.desktop", "com.apple.Passwords", "com.apple.keychainaccess", "com.lastpass.LastPass"] {
            XCTAssertTrue(AXBridge.isPasswordManager(bundleId: bundle), bundle)
        }
        XCTAssertTrue(AXBridge.isPasswordManager(bundleId: "com.apple.Passwords.MenuBarExtra"))
        for bundle in ["com.apple.Safari", "", "com.1passwordish", nil] {
            XCTAssertFalse(AXBridge.isPasswordManager(bundleId: bundle), bundle ?? "nil")
        }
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
