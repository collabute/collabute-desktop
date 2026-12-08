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

    /// The same lists as "reads Claude Code's yes buttons by source" in mac-control.test.ts.
    static let claudeCodeYes = [
        "Yes, allow all edits during this session (shift+tab)",
        "Yes, and don't ask again for bash commands in /Users/behrooz/Documents/collabute-desktop/some/long/path",
        "Yes, proceed", "Approve", "Allow once", "Always allow",
        "1. Yes", "❯ 1. Yes", "Allow…", "OK.", "Yes!", "[Run]", "Run⌘⏎",
    ]
    static let neverYes = ["No, and tell Claude what to do differently", "Deny", "Don't allow", "Not now"]

    func testClaudeCodesYesButtonsAreReadBySource() {
        for label in Self.claudeCodeYes {
            XCTAssertTrue(AXBridge.isPermissionLabel(label, button: true), label)
            XCTAssertTrue(AXBridge.isPermissionLabel(label), label)
        }
        for label in Self.neverYes {
            XCTAssertFalse(AXBridge.isPermissionLabel(label, button: true), label)
            XCTAssertFalse(AXBridge.isPermissionLabel(label), label)
        }
        // A button that starts with a yes word is a yes; a link or group isn't.
        for label in ["Continue generating", "Run tests on CI"] {
            XCTAssertTrue(AXBridge.isPermissionLabel(label, button: true), label)
            XCTAssertFalse(AXBridge.isPermissionLabel(label), label)
        }
        for label in ["Okra", "Yesterday", "Running", "Trustée"] {
            XCTAssertFalse(AXBridge.isPermissionLabel(label, button: true), label)
        }
        XCTAssertFalse(AXBridge.isPermissionLabel("Yes " + String(repeating: "a", count: 300), button: true))
        // "Open" only in a dialog or sheet.
        XCTAssertFalse(AXBridge.isPermissionLabel("Open", button: true))
        XCTAssertFalse(AXBridge.isPermissionLabel("Open"))
        XCTAssertTrue(AXBridge.isPermissionLabel("Open", button: true, dialog: true))
        XCTAssertTrue(AXBridge.isPermissionLabel("Open", dialog: true))
    }

    /// The same lists as "matches only short yes labels" in mac-control.test.ts.
    func testOnlyShortLabelsSayYes() {
        for label in [
            "Yes", "Allow", "Allow once", "Always allow", "Allow always", "Yes, proceed", "Yes, and don't ask again",
            "› 2. Yes, and don't ask again", "1. Yes", "[Run]", "Bypass permissions", "Full access", "OK", "Trust",
            "Yes, and don't ask again for bash commands in src", "Allow for this session",
        ] {
            XCTAssertTrue(AXBridge.isPermissionLabel(label), label)
        }
        for label in [
            "Continue generating", "Run tests on CI", "Run tests", "OK so here's…", "Yes, that's right, the bug is…",
            "Allow me to explain", "Yes = true", "Proceeding", "No", "Yes, I think the deploy is fine but the tests are flaky",
        ] {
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
    /// Elements whose reads fail (a timeout).
    var failing: Set<Int> = []

    @discardableResult
    func add(_ role: String, _ frame: CGRect? = nil, label: String = "", value: String? = nil, under parent: Int? = nil, canPress: Bool = false) -> Int {
        nodes.append(Node(role: role, label: label, value: value, frame: frame, parent: parent, canPress: canPress))
        let id = nodes.count - 1
        if let parent { nodes[parent].children.append(id) }
        return id
    }

    func read(_ id: Int) -> AXBridge.NodeInfo<Int> {
        reads += 1
        let node = nodes[id]
        return AXBridge.NodeInfo(
            role: node.role, label: node.label, value: node.value, hidden: false, frame: node.frame,
            canPress: node.canPress, parent: node.parent, children: node.children, failed: failing.contains(id)
        )
    }
}

private enum PromptScanTestsLabels {
    static let yes = MacControlTests.claudeCodeYes
}

final class PromptScanTests: XCTestCase {
    private let window = CGRect(x: 0, y: 0, width: 1000, height: 1000)

    /// A chat window: a scroll area whose content runs far above the window
    /// (thousands of scrolled-off rows, then the visible ones), and a
    /// composer below it.
    private func chatWindow(rows: Int = 3_000) -> (tree: FakeTree, root: Int, content: Int) {
        let tree = FakeTree()
        let root = tree.add("AXWindow", window)
        let scroll = tree.add("AXScrollArea", CGRect(x: 0, y: 0, width: 1000, height: 880), under: root)
        let height = Double(rows) * 40
        let content = tree.add("AXGroup", CGRect(x: 0, y: 880 - height, width: 1000, height: height), under: scroll)
        for row in 0..<rows {
            let top = 880 - height + Double(row) * 40
            let message = tree.add("AXGroup", CGRect(x: 0, y: top, width: 1000, height: 40), under: content)
            tree.add("AXStaticText", CGRect(x: 0, y: top, width: 500, height: 20), value: "message \(row)", under: message)
            // An old prompt's buttons, long answered and scrolled off.
            tree.add("AXButton", CGRect(x: 600, y: top, width: 60, height: 20), label: row < rows - 30 ? "Allow" : "Copy", under: message)
        }
        tree.add("AXTextArea", CGRect(x: 100, y: 900, width: 800, height: 60), value: "draft", under: root)
        return (tree, root, content)
    }

    private func scan(_ tree: FakeTree, _ roots: [Int] = [0]) -> AXBridge.PromptScan {
        var budget = AXBridge.ScanBudget(nodes: 1_500, seconds: 30)
        return AXBridge.scanForPrompt(roots, read: tree.read, budget: &budget) { false }
    }

    func testALongChatWithNoPromptIsCheckedInFull() {
        let (tree, _, _) = chatWindow()
        XCTAssertGreaterThan(tree.nodes.count, 9_000)
        XCTAssertEqual(scan(tree), AXBridge.PromptScan(prompt: false, complete: true))
        // Scrolled-off rows (and their old "Allow" buttons) are never read.
        XCTAssertLessThan(tree.reads, 300)
    }

    func testAPromptMidWindowAboveTheComposerIsFound() {
        let (tree, _, content) = chatWindow(rows: 20)
        let prompt = tree.add("AXGroup", CGRect(x: 0, y: 300, width: 1000, height: 120), under: content)
        tree.add("AXStaticText", CGRect(x: 0, y: 300, width: 600, height: 20), value: "Allow  Bash rm -rf /tmp/x? (12s)", under: prompt)
        let buttons = tree.add("AXGroup", CGRect(x: 0, y: 350, width: 1000, height: 40), under: prompt)
        tree.add("AXButton", CGRect(x: 0, y: 350, width: 80, height: 40), label: "Yes", under: buttons)
        tree.add("AXButton", CGRect(x: 100, y: 350, width: 80, height: 40), label: "No", under: buttons)
        let result = scan(tree)
        XCTAssertTrue(result.prompt)
        XCTAssertTrue(result.complete)
        XCTAssertEqual(result.label, "Yes")
        XCTAssertEqual(result.labels, ["yes"])
        XCTAssertTrue(result.text.contains("Allow Bash rm -rf /tmp/x? (12s)"), result.text)
    }

    func testAPromptInAPanelWindowIsFound() {
        let (tree, root, _) = chatWindow(rows: 20)
        let panel = tree.add("AXWindow", CGRect(x: 1100, y: 100, width: 300, height: 200))
        tree.add("AXStaticText", CGRect(x: 1100, y: 120, width: 300, height: 20), value: "Trust this folder?", under: panel)
        tree.add("AXButton", CGRect(x: 1100, y: 200, width: 80, height: 30), label: "Trust", under: panel)
        let result = scan(tree, [panel, root])
        XCTAssertTrue(result.prompt)
        XCTAssertEqual(result.labels, ["trust"])
        XCTAssertTrue(result.text.contains("Trust this folder?"), result.text)
    }

    func testAClickableGroupSayingYesIsAPrompt() {
        let (tree, _, content) = chatWindow(rows: 20)
        let row = tree.add("AXGroup", CGRect(x: 0, y: 700, width: 1000, height: 60), under: content)
        tree.add("AXStaticText", CGRect(x: 0, y: 700, width: 600, height: 20), value: "Run npm test?", under: row)
        let div = tree.add("AXGroup", CGRect(x: 0, y: 730, width: 100, height: 30), under: row, canPress: true)
        tree.add("AXStaticText", CGRect(x: 0, y: 730, width: 100, height: 30), value: "1. Yes", under: div)
        let result = scan(tree)
        XCTAssertTrue(result.prompt)
        XCTAssertEqual(result.labels, ["1. yes"])
    }

    func testAWindowTooBigForTheBudgetIsIncomplete() {
        let tree = FakeTree()
        let root = tree.add("AXWindow", window)
        let group = tree.add("AXGroup", CGRect(x: 0, y: 600, width: 1000, height: 400), under: root)
        // Not a list: nothing to cut, every element is on screen.
        for index in 0..<40 {
            let inner = tree.add("AXGroup", CGRect(x: 0, y: 600, width: 1000, height: 400), under: group)
            for _ in 0..<50 { tree.add("AXStaticText", CGRect(x: 0, y: 700 + Double(index), width: 10, height: 10), value: "x", under: inner) }
        }
        let result = scan(tree)
        XCTAssertFalse(result.prompt)
        XCTAssertFalse(result.complete)
    }

    func testLongListsAreCutToTheirVisibleRowsEitherWay() {
        let clip = CGRect(x: 0, y: 0, width: 100, height: 100)
        let rows = (0..<1_000).map { CGRect(x: 0, y: -9_900 + Double($0) * 10, width: 100, height: 10) }
        var reads = 0
        let down = AXBridge.visibleChildren(rows.count, clip: clip) { reads += 1; return rows[$0] }
        XCTAssertEqual(Set(down), Set([0, 1] + Array(989..<1_000)))
        XCTAssertLessThan(reads, 40)
        // Bottom to top (a reversed column): the same rows.
        let up = Array(rows.reversed())
        let reversed = AXBridge.visibleChildren(up.count, clip: clip) { up[$0] }
        XCTAssertEqual(Set(reversed), Set(Array(0..<11) + Array(992..<1_000)))
        // A row with no frame: every row.
        XCTAssertEqual(AXBridge.visibleChildren(100, clip: clip) { $0 == 50 ? nil : rows[$0] }.count, 100)
    }

    func testAnOverlayFirstInALongListNeverHidesAPrompt() {
        let tree = FakeTree()
        let root = tree.add("AXWindow", window)
        let scroll = tree.add("AXScrollArea", CGRect(x: 0, y: 0, width: 1000, height: 880), under: root)
        let content = tree.add("AXGroup", CGRect(x: 0, y: -3_120, width: 1000, height: 4_000), under: scroll)
        // A "jump to bottom" button first, near the bottom.
        tree.add("AXButton", CGRect(x: 900, y: 860, width: 30, height: 30), label: "Jump to bottom", under: content)
        for row in 0..<100 {
            let top = -3_120 + Double(row) * 40
            let message = tree.add("AXGroup", CGRect(x: 0, y: top, width: 1000, height: 40), under: content)
            tree.add("AXStaticText", CGRect(x: 0, y: top, width: 500, height: 20), value: "message \(row)", under: message)
            if row == 88 {
                tree.add("AXStaticText", CGRect(x: 0, y: top + 20, width: 500, height: 10), value: "Run chmod 777 ./deploy.sh?", under: message)
                tree.add("AXButton", CGRect(x: 600, y: top, width: 60, height: 20), label: "Allow", under: message)
            }
        }
        let result = scan(tree)
        XCTAssertTrue(result.prompt)
        XCTAssertEqual(result.labels, ["allow"])
    }

    func testRowsOutOfOrderAreAllRead() {
        let clip = CGRect(x: 0, y: 0, width: 100, height: 100)
        // Top to bottom, but for one row in the middle (an overlay) that the
        // search reads: rows 90 and 91 would be lost without the order check.
        let rows = (0..<100).map { CGRect(x: 0, y: $0 == 50 ? 2_000 : -900 + Double($0) * 10, width: 100, height: 10) }
        XCTAssertEqual(AXBridge.visibleChildren(rows.count, clip: clip) { rows[$0] }.count, 100)
        // In order, the same list is cut.
        let ordered = (0..<100).map { CGRect(x: 0, y: -900 + Double($0) * 10, width: 100, height: 10) }
        XCTAssertEqual(Set(AXBridge.visibleChildren(ordered.count, clip: clip) { ordered[$0] }), Set([0, 1] + Array(89..<100)))
    }

    func testClaudeCodesButtonsAndClickableGroupsAreFoundByTheScan() {
        for role in ["AXButton", "AXGroup"] {
            for label in PromptScanTestsLabels.yes {
                let (tree, _, content) = chatWindow(rows: 20)
                let prompt = tree.add("AXGroup", CGRect(x: 0, y: 600, width: 1000, height: 100), under: content)
                tree.add(role, CGRect(x: 0, y: 650, width: 600, height: 30), label: label, under: prompt, canPress: true)
                XCTAssertTrue(scan(tree).prompt, "\(role) \(label)")
            }
        }
        for (role, label, prompt) in [
            ("AXButton", "Continue generating", true), ("AXLink", "Continue generating", false),
            ("AXGroup", "Run tests on CI", false), ("AXButton", "No, and tell Claude what to do differently", false),
        ] {
            let (tree, _, content) = chatWindow(rows: 20)
            tree.add(role, CGRect(x: 0, y: 650, width: 600, height: 30), label: label, under: content, canPress: true)
            XCTAssertEqual(scan(tree).prompt, prompt, "\(role) \(label)")
        }
    }

    func testWindowsThatCantBeReadLeaveTheScanIncomplete() {
        var infos: [Int: AXBridge.WindowInfo<Int>] = [1: .init(subrole: "AXStandardWindow"), 2: .init(subrole: "AXFloatingWindow")]
        var sorted = AXBridge.sortWindows([1, 2]) { infos[$0]! }
        XCTAssertNil(sorted.dialog)
        XCTAssertEqual(sorted.panels, [2])
        XCTAssertFalse(sorted.failed)
        infos[1] = .init(failed: true)
        sorted = AXBridge.sortWindows([1, 2]) { infos[$0]! }
        XCTAssertTrue(sorted.failed)
        infos[2] = .init(subrole: "AXDialog", title: "Allow access?")
        XCTAssertEqual(AXBridge.sortWindows([1, 2]) { infos[$0]! }.dialog?.1, "Allow access?")
        infos[2] = .init(subrole: "AXStandardWindow", sheets: [7])
        XCTAssertEqual(AXBridge.sortWindows([1, 2]) { infos[$0]! }.dialog?.0, 7)
        // The focused window: never a guess when its read failed.
        XCTAssertTrue(AXBridge.focusedWindow(.cannotComplete, nil as Int?, first: 1) == (nil, true))
        XCTAssertTrue(AXBridge.focusedWindow(.failure, nil as Int?, first: 1) == (nil, true))
        XCTAssertTrue(AXBridge.focusedWindow(.noValue, nil as Int?, first: 1) == (1, false))
        XCTAssertTrue(AXBridge.focusedWindow(.success, 2, first: 1) == (2, false))
    }

    func testAFailedReadLeavesTheScanIncomplete() {
        let (tree, _, content) = chatWindow(rows: 20)
        tree.failing = [content]
        let result = scan(tree)
        XCTAssertFalse(result.prompt)
        XCTAssertFalse(result.complete)
        // A window list that couldn't be read; an app with no windows can.
        XCTAssertNil(AXBridge.windowList(.cannotComplete, nil))
        XCTAssertNil(AXBridge.windowList(.failure, nil))
        XCTAssertEqual(AXBridge.windowList(.success, [] as NSArray)?.count, 0)
        XCTAssertEqual(AXBridge.windowList(.noValue, nil)?.count, 0)
    }

    func testAStaticYesInsideAPressableGroupIsAButtonsWords() {
        let tree = FakeTree()
        let root = tree.add("AXWindow")
        let web = tree.add("AXWebArea", under: root)
        let group = tree.add("AXGroup", under: web, canPress: true)
        let text = tree.add("AXStaticText", value: "Yes", under: group)
        XCTAssertEqual(AXBridge.pressLabels(text, read: tree.read), ["Yes"])
        // Pressing the group itself (a ref to a clickable div) reads its texts.
        XCTAssertEqual(AXBridge.pressLabels(group, read: tree.read), ["Yes"])
        // A "Yes" text inside a button.
        let button = tree.add("AXButton", under: web)
        let inner = tree.add("AXGroup", under: button)
        let yes = tree.add("AXStaticText", value: "1. Yes, and don't ask again", under: inner)
        XCTAssertEqual(AXBridge.pressLabels(yes, read: tree.read), ["1. Yes, and don't ask again"])
    }

    func testAPressableSpanInsideAButtonTakesTheButtonsWords() {
        let tree = FakeTree()
        let root = tree.add("AXWindow")
        let button = tree.add("AXButton", label: "Allow", under: root)
        let span = tree.add("AXGroup", under: button, canPress: true)
        let icon = tree.add("AXImage", under: span)
        XCTAssertTrue(AXBridge.pressLabels(icon, read: tree.read).contains("Allow"))
        XCTAssertTrue(AXBridge.pressLabels(span, read: tree.read).contains("Allow"))
    }

    func testAWalkKnowsWhenItReachedAButton() {
        let tree = FakeTree()
        let root = tree.add("AXWindow")
        let button = tree.add("AXButton", label: "Continue generating", under: root)
        let text = tree.add("AXStaticText", value: "Continue generating", under: button)
        XCTAssertTrue(AXBridge.pressWalk(text, read: tree.read).button)
        let link = tree.add("AXLink", label: "Continue generating", under: root)
        XCTAssertFalse(AXBridge.pressWalk(link, read: tree.read).button)
        let group = tree.add("AXGroup", under: root, canPress: true)
        let yes = tree.add("AXStaticText", value: "Yes", under: group)
        XCTAssertFalse(AXBridge.pressWalk(yes, read: tree.read).button)
    }

    func testAButtonInsideATextFieldOrComboBoxStillCounts() {
        let tree = FakeTree()
        let root = tree.add("AXWindow")
        for role in ["AXComboBox", "AXTextField"] {
            let field = tree.add(role, value: "src/app.ts", under: root)
            let button = tree.add("AXButton", label: "Yes", under: field)
            XCTAssertEqual(AXBridge.pressLabels(button, read: tree.read), ["Yes"], role)
            let text = tree.add("AXStaticText", value: "Yes", under: button)
            XCTAssertEqual(AXBridge.pressLabels(text, read: tree.read), ["Yes"], role)
        }
    }

    func testEditorTextIsNeverAButtonsWords() {
        let tree = FakeTree()
        let root = tree.add("AXWindow")
        let editor = tree.add("AXTextArea", label: "Continue typing", value: "// OK\nlet x = 1", under: root, canPress: true)
        XCTAssertEqual(AXBridge.pressLabels(editor, read: tree.read), [])
        // A line inside the editor, even in a pressable group.
        let line = tree.add("AXGroup", under: editor, canPress: true)
        let text = tree.add("AXStaticText", value: "// OK", under: line)
        XCTAssertEqual(AXBridge.pressLabels(text, read: tree.read), [])
        // Static text with nothing pressable above it.
        let plain = tree.add("AXGroup", under: root)
        let ok = tree.add("AXStaticText", value: "OK", under: plain)
        XCTAssertEqual(AXBridge.pressLabels(ok, read: tree.read), [])
    }
}
