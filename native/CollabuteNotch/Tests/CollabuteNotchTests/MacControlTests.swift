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

/// A fake Accessibility tree for the prompt scan and the press walk.
private final class FakeTree {
    struct Node {
        var role: String
        var label = ""
        var value: String?
        var frame: CGRect?
        var parent: Int?
        var canPress = false
        var children: [Int] = []
    }

    var nodes: [Node] = []
    var reads = 0

    @discardableResult
    func add(_ role: String, _ frame: CGRect? = nil, label: String = "", value: String? = nil, under parent: Int? = nil, canPress: Bool = false) -> Int {
        nodes.append(Node(role: role, label: label, value: value, frame: frame, parent: parent, canPress: canPress))
        let id = nodes.count - 1
        if let parent { nodes[parent].children.append(id) }
        return id
    }

    func scan(_ id: Int, _ text: Bool) -> AXBridge.ScanInfo<Int> {
        reads += 1
        let node = nodes[id]
        return AXBridge.ScanInfo(role: node.role, label: node.label, value: text ? node.value : nil, hidden: false, frame: node.frame, children: node.children)
    }

    func press(_ id: Int) -> AXBridge.PressInfo<Int> {
        let node = nodes[id]
        return AXBridge.PressInfo(role: node.role, label: node.label, value: node.value, canPress: node.canPress, parent: node.parent, children: node.children)
    }
}

final class PromptScanTests: XCTestCase {
    private let window = CGRect(x: 0, y: 0, width: 1000, height: 1000)

    /// A chat window: thousands of history elements above the region and
    /// scrolled out of the window, a few recent messages and the composer
    /// at the bottom.
    private func chatWindow() -> (tree: FakeTree, bottom: Int) {
        let tree = FakeTree()
        let root = tree.add("AXWindow", window)
        let scroll = tree.add("AXScrollArea", window, under: root)
        let content = tree.add("AXGroup", CGRect(x: 0, y: -30_000, width: 1000, height: 31_000), under: scroll)
        for section in 0..<30 {
            // Scrolled out above the window, or in its top half.
            let top = section < 29 ? -30_000 + Double(section) * 1_000 : 100
            let group = tree.add("AXGroup", CGRect(x: 0, y: top, width: 1000, height: 400), under: content)
            for message in 0..<100 {
                let row = tree.add("AXGroup", CGRect(x: 0, y: top + Double(message) * 4, width: 1000, height: 4), under: group)
                tree.add("AXStaticText", value: "old message \(message)", under: row)
                tree.add("AXButton", CGRect(x: 10, y: top, width: 40, height: 4), label: "Allow", under: row)
                tree.add("AXStaticText", value: "more", under: row)
            }
        }
        let bottom = tree.add("AXGroup", CGRect(x: 0, y: 600, width: 1000, height: 300), under: content)
        for message in 0..<5 {
            let row = tree.add("AXGroup", CGRect(x: 0, y: 600 + Double(message) * 50, width: 1000, height: 50), under: bottom)
            tree.add("AXStaticText", CGRect(x: 0, y: 600 + Double(message) * 50, width: 500, height: 20), value: "recent \(message)", under: row)
        }
        tree.add("AXTextArea", CGRect(x: 100, y: 920, width: 800, height: 60), value: "draft", under: root)
        return (tree, bottom)
    }

    private func scan(_ tree: FakeTree, nodes: Int = 1_500) -> AXBridge.PromptScan {
        var budget = AXBridge.ScanBudget(nodes: nodes, seconds: 30)
        let region = AXBridge.promptRegion(window: window, focused: CGRect(x: 100, y: 920, width: 800, height: 60))
        return AXBridge.scanForPrompt(0, region: region, visible: window, read: tree.scan, budget: &budget) { false }
    }

    func testALargeWindowWithNoPromptIsCheckedInFull() {
        let (tree, _) = chatWindow()
        XCTAssertGreaterThan(tree.nodes.count, 10_000)
        let result = scan(tree)
        XCTAssertEqual(result, AXBridge.PromptScan(prompt: false, complete: true))
        // Only the bottom of the window was read: old "Allow" buttons never count.
        XCTAssertLessThan(tree.reads, 100)
    }

    func testAYesInTheBottomOfTheWindowIsAPromptWithItsWords() {
        let (tree, bottom) = chatWindow()
        let prompt = tree.add("AXGroup", CGRect(x: 0, y: 800, width: 1000, height: 100), under: bottom)
        tree.add("AXStaticText", CGRect(x: 0, y: 800, width: 600, height: 20), value: "Allow  Bash rm -rf /tmp/x?", under: prompt)
        let buttons = tree.add("AXGroup", CGRect(x: 0, y: 850, width: 1000, height: 40), under: prompt)
        tree.add("AXButton", CGRect(x: 0, y: 850, width: 80, height: 40), label: "Yes", under: buttons)
        tree.add("AXButton", CGRect(x: 100, y: 850, width: 80, height: 40), label: "No", under: buttons)
        let result = scan(tree)
        XCTAssertTrue(result.prompt)
        XCTAssertTrue(result.complete)
        XCTAssertEqual(result.label, "Yes")
        XCTAssertEqual(result.labels, ["yes"])
        XCTAssertTrue(result.text.contains("allow bash rm -rf /tmp/x?"), result.text)
    }

    func testARegionTooBigForTheBudgetIsIncomplete() {
        let tree = FakeTree()
        let root = tree.add("AXWindow", window)
        let list = tree.add("AXList", CGRect(x: 0, y: 600, width: 1000, height: 400), under: root)
        for _ in 0..<2_000 { tree.add("AXStaticText", CGRect(x: 0, y: 700, width: 10, height: 10), value: "x", under: list) }
        let result = scan(tree)
        XCTAssertFalse(result.prompt)
        XCTAssertFalse(result.complete)
    }

    func testPromptsAreLookedForAtTheBottomAndAroundTheFocus() {
        XCTAssertEqual(AXBridge.promptRegion(window: window, focused: nil), [CGRect(x: 0, y: 550, width: 1000, height: 450)])
        let region = AXBridge.promptRegion(window: window, focused: CGRect(x: 100, y: 100, width: 800, height: 40))
        XCTAssertEqual(region.count, 2)
        XCTAssertEqual(region[1], CGRect(x: 20, y: 0, width: 960, height: 380))
        // A focused document (most of the window) adds nothing.
        XCTAssertEqual(AXBridge.promptRegion(window: window, focused: CGRect(x: 0, y: 0, width: 1000, height: 900)).count, 1)
    }

    func testAStaticYesInsideAPressableGroupIsAButtonsWords() {
        let tree = FakeTree()
        let root = tree.add("AXWindow")
        let web = tree.add("AXWebArea", under: root)
        let group = tree.add("AXGroup", under: web, canPress: true)
        let text = tree.add("AXStaticText", value: "Yes", under: group)
        XCTAssertEqual(AXBridge.pressLabels(text, read: tree.press), ["Yes"])
        // Pressing the group itself (a ref to a clickable div) reads its texts.
        XCTAssertEqual(AXBridge.pressLabels(group, read: tree.press), ["Yes"])
        // A "Yes" text inside a button.
        let button = tree.add("AXButton", under: web)
        let inner = tree.add("AXGroup", under: button)
        let yes = tree.add("AXStaticText", value: "1. Yes, and don't ask again", under: inner)
        XCTAssertEqual(AXBridge.pressLabels(yes, read: tree.press), ["1. Yes, and don't ask again"])
    }

    func testEditorTextIsNeverAButtonsWords() {
        let tree = FakeTree()
        let root = tree.add("AXWindow")
        let editor = tree.add("AXTextArea", value: "// OK\nlet x = 1", under: root, canPress: true)
        XCTAssertEqual(AXBridge.pressLabels(editor, read: tree.press), [])
        // A line inside the editor, even in a pressable group.
        let line = tree.add("AXGroup", under: editor, canPress: true)
        let text = tree.add("AXStaticText", value: "// OK", under: line)
        XCTAssertEqual(AXBridge.pressLabels(text, read: tree.press), [])
        // Static text with nothing pressable above it.
        let plain = tree.add("AXGroup", under: root)
        let ok = tree.add("AXStaticText", value: "OK", under: plain)
        XCTAssertEqual(AXBridge.pressLabels(ok, read: tree.press), [])
    }
}
