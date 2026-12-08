import AppKit
import ApplicationServices
import Carbon
import ScreenCaptureKit

/// What Flow does on the Mac the way a user would: real clicks, keys,
/// scrolls and drags (CGEvent), pastes, menus, bringing apps to the front,
/// and screenshots (ScreenCaptureKit). Points are screen points with the
/// origin at the main display's top-left, as CGEvent and Accessibility use
/// them; Electron maps screenshot pixels to them (src/main/services/mac-control).
extension AXBridge {
    func control(_ request: AXRequest) -> [String: Any] {
        switch request.op {
        case "hit": return hit(request)
        case "activate": return activate(request)
        case "click": return click(request)
        case "type": return typeText(request)
        case "key": return key(request)
        case "paste": return paste(request)
        case "scroll": return scroll(request)
        case "drag": return drag(request)
        case "menu": return menu(request)
        case "focus_info": return focusInfo()
        case "prompt_visible": return promptVisible(request)
        default: return fail("UNKNOWN_OP", "Unknown op \(request.op)")
        }
    }

    // MARK: Looking

    /// What's at a point: the element, its app, and its labels: its own,
    /// and the nearest pressable element's at or above it (a click on a
    /// button's text or icon presses the button). The walk stops there and
    /// never takes a container's, ancestor's or web page's title. A pressable
    /// element with no label of its own is `unlabelledPress`. `url` is the
    /// file under the point, where the app says (Finder).
    private func hit(_ request: AXRequest) -> [String: Any] {
        guard let x = request.double("x"), let y = request.double("y") else {
            return fail("INVALID_ARGS", "x and y are needed.")
        }
        let system = AXUIElementCreateSystemWide()
        AXUIElementSetMessagingTimeout(system, 2)
        func elementAt() -> AXUIElement? {
            var found: AXUIElement?
            return AXUIElementCopyElementAtPosition(system, Float(x), Float(y), &found) == .success ? found : nil
        }
        var element = elementAt()
        // Web content in Electron and Chromium apps only answers once switched on.
        if let first = element {
            var pid: pid_t = 0
            if AXUIElementGetPid(first, &pid) == .success, let app = NSRunningApplication(processIdentifier: pid),
               !isCollabute(app), enableWebContent(app) {
                element = elementAt() ?? first
            }
        }
        guard let element else { return ["ok": true, "found": false, "labels": [String]()] }
        var info = describe(element)
        let found = hitLabels(element)
        info["ok"] = true
        info["found"] = true
        info["labels"] = found.labels
        info["unlabelledPress"] = found.unlabelledPress
        info.merge(pressInfo(element)) { _, new in new }
        if let url = fileURL(element) { info["url"] = url }
        return info
    }

    /// Whether an app is asking the user something, and what: a real dialog
    /// or sheet, or a visible element that says yes to a permission prompt
    /// ("Allow", "Run", "1. Yes"…): a button, or anything pressable (a
    /// clickable web div) whose words say yes. Its web content is switched
    /// on first, so Electron apps' elements are seen. Dialogs and sheets are
    /// checked first; then the app's panels and floating windows, and the
    /// whole focused window. Anything outside a window's frame, or outside
    /// the nearest scroll area's visible frame (scrolled-off history), is
    /// skipped; long lists are cut to their visible rows. `complete` is true
    /// when all of that was covered; the scan stops when the call is
    /// cancelled, and after 1500 elements or 400 ms: then `complete` is
    /// false, and the caller treats a prompt as possibly showing. `labels`
    /// are the yes words seen, `text` the words of the prompts around them,
    /// so a yes is bound to the prompt it answered.
    private func promptVisible(_ request: AXRequest) -> [String: Any] {
        guard let pid = request.int("pid"), pid > 0 else { return fail("INVALID_ARGS", "pid is needed.") }
        let token = request.string("token")
        let root = AXUIElementCreateApplication(pid_t(pid))
        AXUIElementSetMessagingTimeout(root, 1)
        if let app = NSRunningApplication(processIdentifier: pid_t(pid)) { enableWebContent(app) }
        func answer(_ scan: PromptScan) -> [String: Any] {
            if scan.cancelled { return fail("CANCELLED", "Stopped: the call ran out of time.") }
            return ["ok": true, "prompt": scan.prompt, "complete": scan.complete, "label": scan.label, "labels": scan.labels, "text": scan.text]
        }
        var list: AnyObject?
        let status = AXUIElementCopyAttributeValue(root, kAXWindowsAttribute as CFString, &list)
        // Windows that couldn't be read may hold a prompt.
        guard let all = Self.windowList(status, list) else { return answer(PromptScan(complete: false)) }
        let windows = Array(all.prefix(8))
        let read: (AXUIElement) -> NodeInfo<AXUIElement> = { node in self.nodeInfo(node) }
        let sorted = Self.sortWindows(windows) { window in self.windowInfo(window) }
        if let (dialog, title) = sorted.dialog {
            return answer(Self.promptIn(dialog, title: title, dialog: true, read: read))
        }
        var focusedValue: AnyObject?
        let focusedStatus = AXUIElementCopyAttributeValue(root, kAXFocusedWindowAttribute as CFString, &focusedValue)
        let focused = Self.focusedWindow(focusedStatus, focusedValue.map { $0 as! AXUIElement }, first: windows.first)
        var roots = sorted.panels
        if let window = focused.window, !roots.contains(where: { CFEqual($0, window) }) { roots.append(window) }
        var budget = ScanBudget(nodes: 1_500, seconds: 0.4)
        var scan = Self.scanForPrompt(roots, read: read, budget: &budget) { self.cancelled.contains(token) }
        // A window that couldn't be read may hold a prompt.
        if sorted.failed || focused.failed { scan.complete = false }
        return answer(scan)
    }

    /// What sorting an app's windows reads of each.
    struct WindowInfo<Node> {
        var subrole = ""
        var title = ""
        var sheets: [Node] = []
        /// Its subrole or children couldn't be read (an error or a timeout).
        var failed = false
    }

    /// An app's windows sorted for a prompt scan: the first dialog or sheet
    /// (a prompt, with its title), the panels and floating windows to scan,
    /// and whether any window couldn't be read.
    static func sortWindows<Node>(_ windows: [Node], read: (Node) -> WindowInfo<Node>) -> (dialog: (Node, String)?, panels: [Node], failed: Bool) {
        var panels: [Node] = []
        var failed = false
        for window in windows {
            let info = read(window)
            if info.failed { failed = true }
            if ["AXDialog", "AXSystemDialog"].contains(info.subrole) { return ((window, info.title.isEmpty ? "a dialog" : info.title), panels, failed) }
            if let sheet = info.sheets.first { return ((sheet, "a sheet"), panels, failed) }
            if panelSubroles.contains(info.subrole) { panels.append(window) }
        }
        return (nil, panels, failed)
    }

    /// The window to scan: the focused one, or the first window only when
    /// the app says none is focused. Never a guess when the read failed.
    static func focusedWindow<Node>(_ status: AXError, _ focused: Node?, first: Node?) -> (window: Node?, failed: Bool) {
        if status == .success { return focused.map { ($0, false) } ?? (nil, true) }
        if readFailed(status) { return (nil, true) }
        return (first, false)
    }

    /// One window as `sortWindows` reads it.
    func windowInfo(_ window: AXUIElement) -> WindowInfo<AXUIElement> {
        var info = WindowInfo<AXUIElement>()
        var value: AnyObject?
        var status = AXUIElementCopyAttributeValue(window, kAXSubroleAttribute as CFString, &value)
        if Self.readFailed(status) { info.failed = true }
        info.subrole = Self.text(value) ?? ""
        value = nil
        AXUIElementCopyAttributeValue(window, kAXTitleAttribute as CFString, &value)
        info.title = Self.text(value) ?? ""
        value = nil
        status = AXUIElementCopyAttributeValue(window, kAXChildrenAttribute as CFString, &value)
        if Self.readFailed(status) { info.failed = true }
        for child in (value as? [AXUIElement]) ?? [] {
            var role: AnyObject?
            if Self.readFailed(AXUIElementCopyAttributeValue(child, kAXRoleAttribute as CFString, &role)) { info.failed = true }
            if Self.text(role) == "AXSheet" { info.sheets.append(child) }
        }
        return info
    }

    /// The app's windows, or nil when the list couldn't be read (an error or
    /// a timeout, not an app with no windows).
    static func windowList(_ status: AXError, _ value: AnyObject?) -> [AXUIElement]? {
        if status == .noValue { return [] }
        guard status == .success else { return nil }
        return (value as? [AXUIElement]) ?? []
    }

    /// Whether a read failed or timed out, rather than finding nothing there.
    static func readFailed(_ status: AXError) -> Bool {
        ![.success, .noValue, .attributeUnsupported, .actionUnsupported, .notImplemented, .parameterizedAttributeUnsupported].contains(status)
    }

    /// Windows that float over the app's own: inspectors, palettes, panels.
    static let panelSubroles: Set<String> = ["AXFloatingWindow", "AXSystemFloatingWindow"]

    /// What a scan or press walk reads of one element, in one round trip.
    struct NodeInfo<Node> {
        var role = ""
        /// Its title, description, placeholder or help.
        var label = ""
        /// A static text's words.
        var value: String?
        var hidden = false
        var frame: CGRect?
        var canPress = false
        var parent: Node?
        var children: [Node] = []
        /// A read failed or timed out: what's there is unknown.
        var failed = false
    }

    struct PromptScan: Equatable {
        var prompt = false
        var complete = true
        /// The first yes seen, for the title of the ask.
        var label = ""
        /// Every yes seen, normalized and sorted.
        var labels: [String] = []
        /// The words of the prompts they belong to.
        var text = ""
        var cancelled = false
    }

    /// Scans `roots` (windows) for a prompt, skipping any subtree whose frame
    /// lies outside its window's frame or its nearest scroll area's visible
    /// frame. A missing frame keeps the subtree. Children are taken
    /// last-first, so the newest content comes first.
    static func scanForPrompt<Node>(
        _ roots: [Node],
        read: (Node) -> NodeInfo<Node>,
        budget: inout ScanBudget,
        cancelled: () -> Bool
    ) -> PromptScan {
        var scan = PromptScan()
        var contexts: [Node] = []
        var stack: [(node: Node, depth: Int, clip: CGRect?, parent: Node?, grand: Node?)] = roots.reversed().map { ($0, 0, nil, nil, nil) }
        var outOfBudget = false
        var failed = false
        func spend() -> Bool {
            if budget.spend() { return true }
            outOfBudget = true
            return false
        }
        // Any read that failed or timed out leaves the scan incomplete.
        func tracked(_ node: Node) -> NodeInfo<Node> {
            let info = read(node)
            if info.failed { failed = true }
            return info
        }
        while let (node, depth, clip, parent, grand) = stack.popLast() {
            if cancelled() { return PromptScan(cancelled: true) }
            guard spend() else { break }
            let info = tracked(node)
            // Hidden parts of the window ask nothing.
            if info.hidden { continue }
            let rect = info.frame.flatMap { $0.width > 0 && $0.height > 0 ? $0 : nil }
            if let rect, let clip, !rect.intersects(clip) { continue }
            if info.role == "AXSheet" {
                scan.prompt = true
                if scan.label.isEmpty { scan.label = "a sheet" }
                contexts.append(node)
                continue
            }
            if rect != nil, buttonRoles.contains(info.role) || info.canPress {
                let button = yesButtonRoles.contains(info.role)
                let yes = yesWords(node, info, read: tracked, spend: spend).filter { isPermissionLabel($0, button: button) }
                if !yes.isEmpty {
                    scan.prompt = true
                    if scan.label.isEmpty { scan.label = yes[0] }
                    scan.labels += yes
                    // The prompt it belongs to: the group around its buttons.
                    contexts.append(grand ?? parent ?? node)
                    continue
                }
            }
            guard depth < 40 else { continue }
            // A window clips its content; so does a scroll area.
            var inner = clip
            if depth == 0 || info.role == "AXScrollArea", let rect {
                inner = clip.map { $0.intersection(rect) } ?? rect
                if inner!.isNull || inner!.isEmpty { continue }
            }
            var indices = Array(info.children.indices)
            if let inner, info.children.count >= 64 {
                indices = visibleChildren(info.children.count, clip: inner) { index in
                    spend() ? tracked(info.children[index]).frame : nil
                }
            }
            // Pushed in order, popped last-first: newest (bottom) content first.
            for index in indices { stack.append((info.children[index], depth + 1, inner, node, parent)) }
        }
        var texts: [String] = []
        for context in contexts.prefix(3) {
            let found = promptIn(context, title: "", dialog: false, read: tracked)
            scan.labels += found.labels
            if !found.text.isEmpty { texts.append(found.text) }
        }
        scan.complete = !outOfBudget && !failed
        scan.labels = normalized(scan.labels)
        scan.text = String(texts.joined(separator: " | ").prefix(6_000))
        return scan
    }

    /// The rows of a long list (`count` children) that can be inside `clip`.
    /// A list's rows run top to bottom (or bottom to top), so a binary search
    /// over a few frames finds them, and scrolled-off rows are never read.
    /// All rows when frames are missing or out of order: every row read
    /// must run in the chosen direction, and the kept rows must reach the
    /// clip's top and bottom. The first 2 and last 8 always stay (overlays
    /// and composers often come last).
    static func visibleChildren(_ count: Int, clip: CGRect, frameOf: (Int) -> CGRect?) -> [Int] {
        let all = Array(0..<count)
        guard count >= 64, let first = frameOf(0), let last = frameOf(count - 1), first.midY != last.midY else { return all }
        let downward = first.midY < last.midY
        // Every row read, by its place from the top.
        var probes: [Int: CGRect] = [downward ? 0 : count - 1: first, downward ? count - 1 : 0: last]
        // The k-th row from the top.
        func at(_ k: Int) -> CGRect? {
            if let known = probes[k] { return known }
            let rect = frameOf(downward ? k : count - 1 - k)
            if let rect { probes[k] = rect }
            return rect
        }
        // The first row from the top for which `past` holds.
        func search(_ past: (CGRect) -> Bool) -> Int? {
            var low = 0
            var high = count
            while low < high {
                let mid = (low + high) / 2
                guard let rect = at(mid) else { return nil }
                if past(rect) { high = mid } else { low = mid + 1 }
            }
            return low
        }
        guard let start = search({ $0.maxY > clip.minY }), let end = search({ $0.minY >= clip.maxY }), start <= end else { return all }
        let top = max(0, start - 1)
        let bottom = min(count - 1, end)
        // The kept rows reach the clip's edges (or the list's own ends).
        guard let topRect = at(top), let bottomRect = at(bottom),
              top == 0 || topRect.minY <= clip.minY,
              bottom == count - 1 || bottomRect.maxY >= clip.maxY
        else { return all }
        // And every row read runs top to bottom in that order.
        let ordered = probes.keys.sorted().map { probes[$0]! }
        for (above, below) in zip(ordered, ordered.dropFirst()) where above.minY > below.minY { return all }
        var kept = Set((top...bottom).map { downward ? $0 : count - 1 - $0 })
        kept.formUnion(0..<min(2, count))
        kept.formUnion(max(0, count - 8)..<count)
        return kept.sorted()
    }

    /// A pressable element's words, as a yes check reads them: its own
    /// label, then the labels and words of at most 20 static texts inside
    /// it. Never a text field's or document's contents.
    static func yesWords<Node>(_ node: Node, _ info: NodeInfo<Node>, read: (Node) -> NodeInfo<Node>, spend: () -> Bool = { true }) -> [String] {
        var words = [info.label]
        if info.role == "AXStaticText", let value = info.value { words.append(value) }
        var queue = textRoles.contains(info.role) ? [] : info.children
        var seen = 0
        while !queue.isEmpty, seen < 20, spend() {
            let child = read(queue.removeFirst())
            seen += 1
            if textRoles.contains(child.role) || child.hidden { continue }
            if child.role == "AXStaticText" {
                words.append(child.label)
                if let value = child.value { words.append(value) }
            }
            queue += child.children
        }
        return unique(words)
    }

    /// A dialog's, sheet's or prompt group's yes buttons and words, read
    /// from at most 60 elements. In a dialog or sheet "Open" is a yes too.
    static func promptIn<Node>(_ container: Node, title: String, dialog: Bool, read: (Node) -> NodeInfo<Node>) -> PromptScan {
        var scan = PromptScan(prompt: !title.isEmpty, complete: true, label: title)
        var words: [String] = title.isEmpty ? [] : [title]
        var queue: [Node] = [container]
        var seen = 0
        while !queue.isEmpty, seen < 60 {
            let node = queue.removeFirst()
            seen += 1
            let info = read(node)
            if info.hidden { continue }
            if buttonRoles.contains(info.role) {
                if isPermissionLabel(info.label, button: yesButtonRoles.contains(info.role), dialog: dialog) { scan.labels.append(info.label) }
                continue
            }
            // Never a text field's or document's contents.
            if textRoles.contains(info.role) { continue }
            if info.canPress, isPermissionLabel(info.label, dialog: dialog) { scan.labels.append(info.label) }
            if info.role == "AXStaticText", let value = info.value { words.append(value) }
            else if !info.label.isEmpty, info.role != "AXWindow" { words.append(info.label) }
            queue += info.children
        }
        scan.labels = normalized(scan.labels)
        scan.text = String(words.map(collapsed).filter { !$0.isEmpty }.joined(separator: " ").prefix(2_000))
        return scan
    }

    /// Lowercased, spaces collapsed, unique and sorted: the same prompt
    /// reads the same each time.
    static func normalized(_ labels: [String]) -> [String] {
        Array(Set(labels.map { collapsed($0).lowercased() }.filter { !$0.isEmpty })).sorted()
    }

    static func collapsed(_ text: String) -> String {
        text.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
    }

    /// Collapsed, non-empty, first-seen order, at most 24 of 200 characters.
    static func unique(_ words: [String]) -> [String] {
        var out: [String] = []
        for word in words {
            let text = String(collapsed(word).prefix(200))
            if !text.isEmpty, !out.contains(text) { out.append(text) }
        }
        return Array(out.prefix(24))
    }

    /// Roles whose press action, if any, is never a yes: skipped to save a
    /// round trip per element.
    static let neverPressed: Set<String> = ["AXStaticText", "AXWindow", "AXApplication", "AXScrollArea", "AXScrollBar", "AXWebArea", "AXValueIndicator", "AXSplitter"]

    /// One element as a scan or press walk reads it: its role, label,
    /// hidden flag, frame, parent and children in one round trip, a static
    /// text's words, and whether it can be pressed.
    func nodeInfo(_ node: AXUIElement) -> NodeInfo<AXUIElement> {
        let names = [
            kAXRoleAttribute, kAXTitleAttribute, kAXDescriptionAttribute, "AXPlaceholderValue", kAXHelpAttribute,
            kAXHiddenAttribute, kAXPositionAttribute, kAXSizeAttribute, kAXParentAttribute, kAXChildrenAttribute,
        ] as [String]
        var info = NodeInfo<AXUIElement>()
        var values: [String: AnyObject] = [:]
        var list: CFArray?
        let status = AXUIElementCopyMultipleAttributeValues(node, names as CFArray, AXCopyMultipleAttributeOptions(rawValue: 0), &list)
        if status != .success { info.failed = true }
        if let read = list as? [AnyObject], read.count == names.count {
            for (name, value) in zip(names, read) {
                // A missing attribute comes back as an error value; a timeout there is a failed read.
                if CFGetTypeID(value) == AXValueGetTypeID(), AXValueGetType(value as! AXValue) == .axError {
                    var error = AXError.success
                    if AXValueGetValue(value as! AXValue, .axError, &error), Self.readFailed(error) { info.failed = true }
                    continue
                }
                values[name] = value
            }
        } else {
            info.failed = true
        }
        info.role = Self.text(values[kAXRoleAttribute]) ?? ""
        info.label = [kAXTitleAttribute, kAXDescriptionAttribute, "AXPlaceholderValue", kAXHelpAttribute]
            .lazy.compactMap { Self.text(values[$0]) }.first ?? ""
        info.hidden = (values[kAXHiddenAttribute] as? Bool) == true
        if let position = values[kAXPositionAttribute], let size = values[kAXSizeAttribute] {
            var point = CGPoint.zero
            var extent = CGSize.zero
            if AXValueGetValue(position as! AXValue, .cgPoint, &point), AXValueGetValue(size as! AXValue, .cgSize, &extent) {
                info.frame = CGRect(origin: point, size: extent)
            }
        }
        info.parent = values[kAXParentAttribute].map { $0 as! AXUIElement }
        info.children = (values[kAXChildrenAttribute] as? [AXUIElement]) ?? []
        if info.role == "AXStaticText" {
            var value: AnyObject?
            let status = AXUIElementCopyAttributeValue(node, kAXValueAttribute as CFString, &value)
            if Self.readFailed(status) { info.failed = true }
            if let text = Self.text(value) { info.value = String(text.prefix(2_000)) }
        }
        if !Self.neverPressed.contains(info.role), !Self.textRoles.contains(info.role) {
            var names: CFArray?
            let status = AXUIElementCopyActionNames(node, &names)
            if Self.readFailed(status) { info.failed = true }
            info.canPress = ((names as? [String]) ?? []).contains(kAXPressAction as String)
        }
        return info
    }

    /// Elements a click presses as a button. Keep in step with BUTTON_ROLES in rails.ts.
    static let buttonRoles: Set<String> = ["AXButton", "AXMenuItem", "AXMenuButton", "AXPopUpButton", "AXCheckBox", "AXRadioButton", "AXLink"]

    /// Text fields and documents: their contents are never a button's words
    /// (an editor line "// OK" is code, not a yes).
    static let textRoles: Set<String> = ["AXTextField", "AXTextArea", "AXSearchField", "AXComboBox", "AXSecureTextField", "AXWebArea"]

    /// The words of what a click at `element` presses. The walk goes up at
    /// most 6 levels, taking each element's label, until a button-role
    /// element, whose words (label and static texts) it takes too. A
    /// pressable element on the way (a clickable web div) adds its static
    /// texts. The hit element's own words count unless it's a text field or
    /// document. Words inside a text field or area above the hit (an editor
    /// line "// OK" in a clickable line) never count; a button inside a text
    /// field or combo box does. No words if nothing on the way is pressable.
    static func pressLabels<Node>(_ element: Node, read: (Node) -> NodeInfo<Node>) -> [String] {
        pressWalk(element, read: read).labels
    }

    /// `pressLabels`, and whether the walk reached a button-role element:
    /// then its words are read under the button rule (`isPermissionLabel`).
    static func pressWalk<Node>(_ element: Node, read: (Node) -> NodeInfo<Node>) -> (labels: [String], button: Bool) {
        var words: [String] = []
        var pressable = false
        var current: Node? = element
        for level in 0..<7 {
            guard let node = current else { break }
            let info = read(node)
            if level > 0, ["AXWindow", "AXApplication", "AXWebArea"].contains(info.role) { break }
            if textRoles.contains(info.role) {
                // The hit is a text field or document, or text inside one:
                // what's gathered so far is its contents.
                words = []
                pressable = false
            } else if buttonRoles.contains(info.role) {
                return (unique(words + yesWords(node, info, read: read)), yesButtonRoles.contains(info.role))
            } else if info.canPress, !pressable {
                pressable = true
                words += yesWords(node, info, read: read)
            } else {
                words.append(info.label)
                if level == 0, info.role == "AXStaticText", let value = info.value { words.append(value) }
            }
            current = info.parent
        }
        return (pressable ? unique(words) : [], false)
    }

    /// The press walk on the live element, for hit and describe: its words,
    /// whether they're a button's, and whether it's in a dialog or sheet.
    func pressInfo(_ element: AXUIElement) -> [String: Any] {
        let walk = Self.pressWalk(element) { nodeInfo($0) }
        return ["pressLabels": walk.labels, "pressButton": walk.button, "pressInDialog": inDialog(element)]
    }

    /// Whether an element is in a dialog window or a sheet.
    func inDialog(_ element: AXUIElement) -> Bool {
        if let window = attribute(element, kAXWindowAttribute), ["AXDialog", "AXSystemDialog"].contains(string(window as! AXUIElement, kAXSubroleAttribute) ?? "") {
            return true
        }
        var current: AXUIElement? = element
        for _ in 0..<40 {
            guard let node = current else { break }
            let role = string(node, kAXRoleAttribute) ?? ""
            if role == "AXSheet" { return true }
            if role == "AXWindow" || role == "AXApplication" { break }
            current = attribute(node, kAXParentAttribute).map { $0 as! AXUIElement }
        }
        return false
    }

    /// Button roles whose labels are read under the button rule. Keep in
    /// step with YES_BUTTON_ROLES in rails.ts.
    static let yesButtonRoles: Set<String> = ["AXButton", "AXMenuItem", "AXRadioButton", "AXCheckBox", "AXPopUpButton", "AXMenuButton"]

    static let yesWordList = #"yes|proceed|continue|ok|okay|accept|allow|approve|always allow|always approve|allow always|don['’]t ask again|full access|trust|run|execute|bypass"#
    static let yesQualifier = #"(?:once|always|anyway|all|everything|permissions|access|for (?:this|the) (?:session|chat|conversation|project|workspace|folder)|this (?:time|session|chat|conversation|project|workspace|folder|command|tool))"#
    static let yesLongForm = #", (?:allow|and don['’]t ask again|don['’]t ask again|always|for this session|proceed)(?![\p{L}\p{N}_])"#

    /// A yes to a permission prompt. Leading numbers, bullets and symbols
    /// ("1. Yes", "❯ Yes", "[Run]") are trimmed first. "Open" is a yes only
    /// in a dialog or sheet.
    /// - Button rule (`button`: a button-role element's label, or a click
    ///   that reached one): starts with a yes word followed by the end, a
    ///   comma, a space or "(", at most 300 characters ("Yes, allow all
    ///   edits during this session (shift+tab)", "Continue generating"), or
    ///   anything the strict rule takes ("Allow…", "[Run]").
    /// - Strict rule (anything else pressable): a yes word alone or with a
    ///   qualifier ("Allow once"), or "<yes word>, <at most 4 words>", within
    ///   40 characters; or a long form within 300: "<yes word>, allow…",
    ///   "…, and don't ask again…", "…, don't ask again…", "…, always…",
    ///   "…, for this session…", "…, proceed…".
    /// Keep in step with isPermissionLabel in rails.ts.
    static func isPermissionLabel(_ text: String, button: Bool = false, dialog: Bool = false) -> Bool {
        func matches(_ text: String, _ pattern: String) -> Bool {
            text.range(of: pattern, options: [.regularExpression, .caseInsensitive]) != nil
        }
        let yes = "(?:" + (dialog ? "open|" : "") + yesWordList + ")"
        var core = text.trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: #"^[^\p{L}]{0,8}"#, with: "", options: .regularExpression)
        guard matches(core, #"^\p{L}"#) else { return false }
        if button, core.utf16.count <= 300, matches(core, "^" + yes + #"(?:$|[,\s(])"#) { return true }
        core = collapsed(core.replacingOccurrences(of: #"[^\p{L}\p{N}]+$"#, with: "", options: .regularExpression))
        let length = core.utf16.count
        if length <= 40, matches(core, "^" + yes + "(?: " + yesQualifier + ")?$") { return true }
        guard matches(core, "^" + yes + ", \\S"), let comma = core.firstIndex(of: ",") else { return false }
        let rest = core[core.index(after: comma)...].split(separator: " ")
        if length <= 40, rest.count <= 4 { return true }
        return length <= 300 && matches(core, "^" + yes + yesLongForm)
    }

    /// A scan's limit: so many elements, or so long, whichever comes first.
    struct ScanBudget {
        var nodes: Int
        let deadline: Date

        init(nodes: Int, seconds: TimeInterval, now: Date = Date()) {
            self.nodes = nodes
            deadline = now.addingTimeInterval(seconds)
        }

        /// One more element, if the budget allows it.
        mutating func spend(now: Date = Date()) -> Bool {
            guard nodes > 0, now < deadline else { return false }
            nodes -= 1
            return true
        }
    }

    /// A menu item's path from the menu bar (or a context menu) down, given
    /// the chain from the item up: its title and its menus' item titles.
    static func menuTitles(_ chain: [(role: String, title: String)]) -> [String] {
        var titles: [String] = []
        for (role, title) in chain {
            if role == "AXMenuItem" || role == "AXMenuBarItem" {
                if !title.isEmpty { titles.append(title) }
            } else if role != "AXMenu" {
                break
            }
        }
        return titles.reversed()
    }

    /// An element's own words: its title, description, placeholder or help,
    /// or a static text's value. Never a container's (a group, a web page).
    func ownText(_ node: AXUIElement) -> String? {
        let role = string(node, kAXRoleAttribute) ?? ""
        if Self.containers.contains(role) || role == "AXWindow" || role == "AXApplication" { return nil }
        let text = label(node)
        if !text.isEmpty { return String(text.prefix(200)) }
        if role == "AXStaticText", let value = string(node, kAXValueAttribute) { return String(value.prefix(200)) }
        return nil
    }

    /// The labels a click at `element` acts under. See `hit`.
    func hitLabels(_ element: AXUIElement) -> (labels: [String], unlabelledPress: Bool) {
        let press = kAXPressAction as String
        var labels: [String] = []
        if let text = ownText(element) { labels.append(text) }
        if actions(element).contains(press) {
            return (labels, labels.isEmpty)
        }
        var current = attribute(element, kAXParentAttribute).map { $0 as! AXUIElement }
        for _ in 0..<6 {
            guard let node = current else { break }
            let role = string(node, kAXRoleAttribute) ?? ""
            if role == "AXWindow" || role == "AXApplication" || role == "AXWebArea" { break }
            if actions(node).contains(press) {
                let own = ownText(node)
                if let own, !labels.contains(own) { labels.append(own) }
                return (labels, own == nil)
            }
            current = attribute(node, kAXParentAttribute).map { $0 as! AXUIElement }
        }
        return (labels, false)
    }

    /// The file an element stands for (Finder's items), from it or a few levels up.
    private func fileURL(_ element: AXUIElement) -> String? {
        var current: AXUIElement? = element
        for _ in 0..<4 {
            guard let node = current else { return nil }
            if let value = attribute(node, kAXURLAttribute) {
                if let url = value as? URL { return url.absoluteString }
                if let text = value as? String { return text }
            }
            let role = string(node, kAXRoleAttribute) ?? ""
            if role == "AXWindow" || role == "AXApplication" { return nil }
            current = attribute(node, kAXParentAttribute).map { $0 as! AXUIElement }
        }
        return nil
    }

    func focusedElement() -> AXUIElement? {
        let system = AXUIElementCreateSystemWide()
        AXUIElementSetMessagingTimeout(system, 2)
        return attribute(system, kAXFocusedUIElementAttribute).map { $0 as! AXUIElement }
    }

    /// The focused element: whether it's secure, what it is, and whether it
    /// sits in editable web content (Electron renders text fields as that).
    private func focusInfo() -> [String: Any] {
        let focused = focusedElement()
        var pid: pid_t = 0
        if let focused { AXUIElementGetPid(focused, &pid) }
        return [
            "ok": true,
            "secureInput": IsSecureEventInputEnabled(),
            "focusedSecure": focused.map(isSecure) ?? false,
            "focusedRole": focused.flatMap { string($0, kAXRoleAttribute) } ?? "",
            "focusedSubrole": focused.flatMap { string($0, kAXSubroleAttribute) } ?? "",
            "focusedLabel": String((focused.map(label) ?? "").prefix(200)),
            "focusedDescription": String((focused.flatMap { string($0, kAXDescriptionAttribute) } ?? "").prefix(200)),
            "focusedEditableAncestor": focused.map { attribute($0, "AXEditableAncestor") != nil } ?? false,
            "focusedPid": Int(pid),
        ]
    }

    /// Typing is refused into password fields and while macOS has secure
    /// keyboard entry on (a password prompt, a terminal's Secure Keyboard Entry).
    private func secureBlock() -> [String: Any]? {
        if IsSecureEventInputEnabled() {
            return fail("SECURE_INPUT", "Secure keyboard entry is on (a password prompt or Secure Keyboard Entry), so Flow can't type right now.")
        }
        if let focused = focusedElement(), isSecure(focused) {
            return fail("SECURE_FIELD", "The focused field is a password field. Ask the user to type it.")
        }
        return nil
    }

    /// The app and field keys are meant for, as they were when the call started.
    struct FocusPin {
        let pid: pid_t
        let element: AXUIElement?
        let token: String?
    }

    /// Pins the app in front (it must be `pid` when one is given) and its focused field.
    private func pinFocus(_ request: AXRequest) -> (FocusPin?, [String: Any]?) {
        let front = NSWorkspace.shared.frontmostApplication?.processIdentifier
        let wanted = request.int("pid").map { pid_t($0) } ?? front
        guard let pid = wanted, front == pid else {
            return (nil, fail("FOCUS_CHANGED", "Focus changed: the app the keys were for isn't in front any more, so nothing was typed."))
        }
        return (FocusPin(pid: pid, element: focusedElement(), token: request.string("token")), nil)
    }

    /// Why typing must stop now: the call was given up on, another app or
    /// field took the keyboard, or secure entry came on. Nil to go on.
    private func interrupted(_ pin: FocusPin, field: Bool = true) -> [String: Any]? {
        if cancelled.contains(pin.token) {
            return fail("CANCELLED", "Stopped: the call ran out of time.")
        }
        if NSWorkspace.shared.frontmostApplication?.processIdentifier != pin.pid {
            return fail("FOCUS_CHANGED", "Focus changed: another app came to the front, so Flow stopped.")
        }
        if field {
            let now = focusedElement()
            let same: Bool
            switch (pin.element, now) {
            case (nil, nil): same = true
            case let (before?, after?): same = CFEqual(before, after)
            default: same = false
            }
            if !same { return fail("FOCUS_CHANGED", "Focus changed: another field has the keyboard now, so Flow stopped.") }
        }
        if IsSecureEventInputEnabled() {
            return fail("SECURE_INPUT", "Secure keyboard entry came on, so Flow stopped.")
        }
        return nil
    }

    // MARK: Apps and windows

    private func activate(_ request: AXRequest) -> [String: Any] {
        guard let name = request.app else { return fail("APP_NOT_FOUND", "Say which app.") }
        guard let app = findApp(name) else { return missingApp(name) }
        if isCollabute(app) {
            return fail("COLLABUTE_WINDOW", "That's Collabute itself; Flow doesn't act on its own windows.")
        }
        if let stop = stale(request) { return stop }
        let wanted = request.string("window")
        if !bringToFront(app, window: wanted), let wanted {
            return fail("WINDOW_NOT_FOUND", "\(app.localizedName ?? name) has no window called \"\(wanted)\". Its windows: \(windowTitles(of: app).joined(separator: ", "))")
        }
        return ["ok": true, "app": app.localizedName ?? name, "bundleId": app.bundleIdentifier ?? "", "pid": Int(app.processIdentifier)]
    }

    /// Brings an app to the front, and the window whose title contains
    /// `wanted` above its others. False when no window matched.
    @discardableResult
    func bringToFront(_ app: NSRunningApplication, window wanted: String?) -> Bool {
        if app.isHidden { app.unhide() }
        app.activate(options: [.activateAllWindows])
        let root = AXUIElementCreateApplication(app.processIdentifier)
        AXUIElementSetMessagingTimeout(root, 2)
        // macOS can decline activation asked for by a background app; this it can't.
        AXUIElementSetAttributeValue(root, kAXFrontmostAttribute as CFString, kCFBooleanTrue)
        var raised = wanted == nil
        if let wanted = wanted?.lowercased(), let windows = attribute(root, kAXWindowsAttribute) as? [AXUIElement],
           let match = windows.first(where: { (string($0, kAXTitleAttribute) ?? "").lowercased().contains(wanted) }) {
            AXUIElementSetAttributeValue(match, kAXMinimizedAttribute as CFString, kCFBooleanFalse)
            AXUIElementPerformAction(match, kAXRaiseAction as CFString)
            AXUIElementSetAttributeValue(match, kAXMainAttribute as CFString, kCFBooleanTrue)
            raised = true
        }
        for _ in 0..<20 {
            if NSWorkspace.shared.frontmostApplication?.processIdentifier == app.processIdentifier { break }
            usleep(50_000)
        }
        return raised
    }

    /// A menu title as compared: case aside, without a trailing "…" or "...".
    static func menuKey(_ text: String) -> String {
        var key = text.trimmingCharacters(in: .whitespaces).lowercased()
        for suffix in ["…", "..."] where key.hasSuffix(suffix) {
            key.removeLast(suffix.count)
        }
        return key.trimmingCharacters(in: .whitespaces)
    }

    /// Presses a menu bar item by its exact titles, e.g. ["File", "New Window"].
    /// `dryRun` only finds it and says what it found.
    private func menu(_ request: AXRequest) -> [String: Any] {
        let path = request.strings("path")
        guard !path.isEmpty else { return fail("INVALID_ARGS", "Say the menu path, e.g. File, New Window.") }
        guard let name = request.app else { return fail("APP_NOT_FOUND", "Say which app.") }
        guard let app = findApp(name) else { return missingApp(name) }
        if isCollabute(app) {
            return fail("COLLABUTE_WINDOW", "That's Collabute itself; Flow doesn't act on its own windows.")
        }
        let root = AXUIElementCreateApplication(app.processIdentifier)
        AXUIElementSetMessagingTimeout(root, 3)
        guard let bar = attribute(root, kAXMenuBarAttribute).map({ $0 as! AXUIElement }) else {
            return fail("ELEMENT_NOT_FOUND", "\(app.localizedName ?? name) has no menu bar.")
        }
        func items(of element: AXUIElement) -> [AXUIElement] {
            var children = attribute(element, kAXChildrenAttribute) as? [AXUIElement] ?? []
            // A menu bar item or submenu item holds its menu as its one child.
            if children.count == 1, string(children[0], kAXRoleAttribute) == "AXMenu" {
                children = attribute(children[0], kAXChildrenAttribute) as? [AXUIElement] ?? []
            }
            return children
        }
        var current = bar
        var resolved: [String] = []
        for wanted in path {
            let options = items(of: current).map { ($0, string($0, kAXTitleAttribute) ?? "") }.filter { !$0.1.isEmpty }
            let key = Self.menuKey(wanted)
            guard let match = options.first(where: { Self.menuKey($0.1) == key }) else {
                let titles = options.map(\.1).prefix(40).joined(separator: ", ")
                return fail("ELEMENT_NOT_FOUND", "No menu item called exactly \"\(wanted)\"\(resolved.isEmpty ? "" : " under \(resolved.joined(separator: " > "))"). There is: \(titles)")
            }
            current = match.0
            resolved.append(match.1)
        }
        if let enabled = attribute(current, kAXEnabledAttribute) as? Bool, !enabled {
            return fail("FAILED", "\(resolved.joined(separator: " > ")) is greyed out right now.")
        }
        if request.bool("dryRun") {
            return ["ok": true, "resolved": resolved, "app": app.localizedName ?? name, "bundleId": app.bundleIdentifier ?? ""]
        }
        if let stop = stale(request) { return stop }
        let result = AXUIElementPerformAction(current, kAXPressAction as CFString)
        guard result == .success else { return fail("PRESS_FAILED", "Couldn't press \(resolved.joined(separator: " > ")) (\(result.rawValue)).") }
        return ["ok": true, "pressed": resolved]
    }

    // MARK: Mouse

    private func point(_ request: AXRequest, _ x: String, _ y: String) -> CGPoint? {
        guard let px = request.double(x), let py = request.double(y), px.isFinite, py.isFinite else { return nil }
        return CGPoint(x: px, y: py)
    }

    private func click(_ request: AXRequest) -> [String: Any] {
        guard let at = point(request, "x", "y") else { return fail("INVALID_ARGS", "x and y are needed.") }
        let button: CGMouseButton = request.string("button") == "right" ? .right : .left
        if let stop = stale(request) { return stop }
        postClick(at: at, button: button, count: max(1, min(request.int("count") ?? 1, 3)))
        return ["ok": true]
    }

    func postClick(at point: CGPoint, button: CGMouseButton, count: Int) {
        let source = CGEventSource(stateID: .hidSystemState)
        let (down, up): (CGEventType, CGEventType) = button == .right ? (.rightMouseDown, .rightMouseUp) : (.leftMouseDown, .leftMouseUp)
        CGEvent(mouseEventSource: source, mouseType: .mouseMoved, mouseCursorPosition: point, mouseButton: button)?.post(tap: .cghidEventTap)
        usleep(40_000)
        for click in 1...max(1, count) {
            for type in [down, up] {
                guard let event = CGEvent(mouseEventSource: source, mouseType: type, mouseCursorPosition: point, mouseButton: button) else { continue }
                event.setIntegerValueField(.mouseEventClickState, value: Int64(click))
                event.post(tap: .cghidEventTap)
                usleep(20_000)
            }
            usleep(40_000)
        }
    }

    private func scroll(_ request: AXRequest) -> [String: Any] {
        var remainingY = Int32(clamping: request.int("dy") ?? 0)
        var remainingX = Int32(clamping: request.int("dx") ?? 0)
        guard remainingX != 0 || remainingY != 0 else { return fail("INVALID_ARGS", "Say which way to scroll.") }
        let source = CGEventSource(stateID: .hidSystemState)
        // Scrolling goes to what's under the pointer: the point given, else the app's window.
        var target = point(request, "x", "y")
        if target == nil {
            let app = request.app.flatMap(findApp) ?? frontApp()
            if let app, !isCollabute(app), let window = window(of: app), let rect = frame(window) {
                target = CGPoint(x: rect.midX, y: rect.midY)
            }
        }
        if let stop = stale(request) { return stop }
        if let target {
            CGEvent(mouseEventSource: source, mouseType: .mouseMoved, mouseCursorPosition: target, mouseButton: .left)?.post(tap: .cghidEventTap)
            usleep(40_000)
        }
        // A few lines at a time: some apps drop one big jump.
        while remainingX != 0 || remainingY != 0 {
            let stepY = max(-3, min(3, remainingY))
            let stepX = max(-3, min(3, remainingX))
            CGEvent(scrollWheelEvent2Source: source, units: .line, wheelCount: 2, wheel1: stepY, wheel2: stepX, wheel3: 0)?
                .post(tap: .cghidEventTap)
            remainingY -= stepY
            remainingX -= stepX
            usleep(25_000)
        }
        return ["ok": true]
    }

    private func drag(_ request: AXRequest) -> [String: Any] {
        guard let from = point(request, "fromX", "fromY"), let to = point(request, "toX", "toY") else {
            return fail("INVALID_ARGS", "from and to points are needed.")
        }
        if let stop = stale(request) { return stop }
        let source = CGEventSource(stateID: .hidSystemState)
        func post(_ type: CGEventType, _ at: CGPoint) {
            CGEvent(mouseEventSource: source, mouseType: type, mouseCursorPosition: at, mouseButton: .left)?.post(tap: .cghidEventTap)
        }
        post(.mouseMoved, from)
        usleep(50_000)
        post(.leftMouseDown, from)
        usleep(100_000)
        let steps = 20
        for step in 1...steps {
            let t = CGFloat(step) / CGFloat(steps)
            post(.leftMouseDragged, CGPoint(x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t))
            usleep(16_000)
        }
        usleep(60_000)
        post(.leftMouseUp, to)
        return ["ok": true]
    }

    // MARK: Keyboard

    /// Keys go in after the session tap, like the dictation paste, so
    /// Collabute's own ⌘ listener never hears them as the user's.
    func postKey(_ code: CGKeyCode, flags: CGEventFlags) {
        let source = CGEventSource(stateID: .combinedSessionState)
        for keyDown in [true, false] {
            guard let event = CGEvent(keyboardEventSource: source, virtualKey: code, keyDown: keyDown) else { continue }
            event.flags = flags
            event.post(tap: .cgAnnotatedSessionEventTap)
        }
    }

    /// The focused element takes text: a text field or area, combo or
    /// search field, or editable web content. Never a password field.
    func focusTakesText() -> Bool {
        guard let focused = focusedElement(), !isSecure(focused) else { return false }
        return AXBridge.takesText(
            role: string(focused, kAXRoleAttribute) ?? "",
            subrole: string(focused, kAXSubroleAttribute) ?? "",
            editableAncestor: attribute(focused, "AXEditableAncestor") != nil
        )
    }

    /// Modifier flags from a JSON number: nil unless finite, whole and in range
    /// (UInt64(_:) traps on NaN, infinity and negatives).
    static func keyFlags(_ value: Double?) -> UInt64? {
        guard let value else { return 0 }
        guard value.isFinite, value >= 0, value <= Double(UInt32.max), value == value.rounded() else { return nil }
        return UInt64(value)
    }

    static func takesText(role: String, subrole: String, editableAncestor: Bool) -> Bool {
        ["AXTextField", "AXTextArea", "AXComboBox", "AXSearchField"].contains(role)
            || subrole == "AXSearchField"
            || editableAncestor
    }

    /// `strokes: [{keyCode, flags, editable?}]`; nil when one is unreadable.
    static func parseStrokes(_ list: [[String: Any]]) -> [(CGKeyCode, CGEventFlags, Bool)]? {
        var strokes: [(CGKeyCode, CGEventFlags, Bool)] = []
        for stroke in list {
            guard let code = (stroke["keyCode"] as? NSNumber)?.intValue, (0...127).contains(code) else {
                return nil
            }
            let flags = (stroke["flags"] as? NSNumber)?.uint64Value ?? 0
            let editable = (stroke["editable"] as? NSNumber)?.boolValue ?? false
            strokes.append((CGKeyCode(code), CGEventFlags(rawValue: flags), editable))
        }
        return strokes
    }

    /// One or more strokes (`strokes: [{keyCode, flags, editable?}]`, or one
    /// `keyCode`/`flags`), `repeat` times, into the pinned app. A key may move
    /// focus (Tab does), so focus is checked again before every stroke: the
    /// app, that no password field has it, and for a stroke marked
    /// `editable` (Delete, Space: harmless only in a text field) that a text
    /// field still has it.
    private func key(_ request: AXRequest) -> [String: Any] {
        var strokes: [(CGKeyCode, CGEventFlags, Bool)] = []
        if let list = request.args["strokes"] as? [[String: Any]] {
            guard let parsed = AXBridge.parseStrokes(list) else {
                return fail("INVALID_ARGS", "Each stroke needs a keyCode.")
            }
            strokes = parsed
        } else if let code = request.int("keyCode"), (0...127).contains(code) {
            guard let flags = AXBridge.keyFlags(request.double("flags")) else {
                return fail("INVALID_ARGS", "flags must be a whole number of modifier flags.")
            }
            strokes.append((CGKeyCode(code), CGEventFlags(rawValue: flags), false))
        }
        guard !strokes.isEmpty, strokes.count <= 10 else { return fail("INVALID_ARGS", "keyCode is needed.") }
        if let blocked = secureBlock() { return blocked }
        let (pinned, failure) = pinFocus(request)
        guard let pin = pinned else { return failure ?? fail("FOCUS_CHANGED", "Focus changed.") }
        let times = max(1, min(request.int("repeat") ?? 1, 50))
        for _ in 0..<times {
            for (code, flags, editable) in strokes {
                if let stop = interrupted(pin, field: false) { return stop }
                if let focused = focusedElement(), isSecure(focused) {
                    return fail("SECURE_FIELD", "A password field has focus now, so Flow stopped pressing keys.")
                }
                if editable && !focusTakesText() {
                    return fail("NOT_EDITABLE", "Focus moved off the text field, so Flow stopped before a key that would act on something else there.")
                }
                postKey(code, flags: flags)
                usleep(30_000)
            }
        }
        return ["ok": true]
    }

    /// Types text as keyboard input into the pinned app and field. Line
    /// breaks are Return and tabs are Tab, as if typed; other control
    /// characters are refused. Stops if focus moves or the call is given up on.
    private func typeText(_ request: AXRequest) -> [String: Any] {
        guard let text = request.args["text"] as? String, !text.isEmpty else { return fail("INVALID_ARGS", "Nothing to type.") }
        if text.unicodeScalars.contains(where: { ($0.value < 0x20 && $0 != "\n" && $0 != "\t") || $0.value == 0x7F }) {
            return fail("INVALID_ARGS", "Only line breaks and tabs can be typed among control characters.")
        }
        if let blocked = secureBlock() { return blocked }
        let (pinned, failure) = pinFocus(request)
        guard let pin = pinned else { return failure ?? fail("FOCUS_CHANGED", "Focus changed.") }
        let source = CGEventSource(stateID: .combinedSessionState)
        var chunk: [UniChar] = []
        var typed = 0
        func flush() -> [String: Any]? {
            guard !chunk.isEmpty else { return nil }
            if let stop = interrupted(pin) { return stop }
            for keyDown in [true, false] {
                guard let event = CGEvent(keyboardEventSource: source, virtualKey: 0, keyDown: keyDown) else { continue }
                event.flags = []
                chunk.withUnsafeBufferPointer { event.keyboardSetUnicodeString(stringLength: $0.count, unicodeString: $0.baseAddress) }
                event.post(tap: .cgAnnotatedSessionEventTap)
            }
            chunk.removeAll()
            usleep(12_000)
            return nil
        }
        func stopped(_ body: [String: Any]) -> [String: Any] {
            var body = body
            body["typed"] = typed
            return body
        }
        for scalar in text.unicodeScalars {
            switch scalar {
            case "\n", "\t":
                if let stop = flush() { return stopped(stop) }
                if let stop = interrupted(pin) { return stopped(stop) }
                postKey(CGKeyCode(scalar == "\n" ? kVK_Return : kVK_Tab), flags: [])
                usleep(12_000)
            default:
                chunk.append(contentsOf: String(scalar).utf16)
                if chunk.count >= 16, let stop = flush() { return stopped(stop) }
            }
            typed += 1
        }
        if let stop = flush() { return stopped(stop) }
        return ["ok": true, "typed": typed]
    }

    // MARK: Clipboard

    static let transientType = NSPasteboard.PasteboardType("org.nspasteboard.TransientType")
    static let concealedType = NSPasteboard.PasteboardType("org.nspasteboard.ConcealedType")

    /// Pastes text into the pinned app and field: the clipboard's items (every
    /// type) are kept, Flow's text goes on marked transient so clipboard
    /// managers skip it, ⌘V, then the user's items come back unless something
    /// else changed the clipboard meanwhile. A password a password manager put
    /// there (marked concealed) isn't put back: it stays cleared, as the
    /// manager meant to clear it. `submit` presses Return after.
    private func paste(_ request: AXRequest) -> [String: Any] {
        guard let text = request.args["text"] as? String, !text.isEmpty else { return fail("INVALID_ARGS", "Nothing to paste.") }
        if let blocked = secureBlock() { return blocked }
        let (pinned, failure) = pinFocus(request)
        guard let pin = pinned else { return failure ?? fail("FOCUS_CHANGED", "Focus changed.") }
        let board = NSPasteboard.general
        let concealed = board.types?.contains(Self.concealedType) == true
        let saved: [[(NSPasteboard.PasteboardType, Data)]] = (board.pasteboardItems ?? []).map { item in
            item.types.compactMap { type in item.data(forType: type).map { (type, $0) } }
        }
        board.clearContents()
        let item = NSPasteboardItem()
        item.setString(text, forType: .string)
        item.setData(Data(), forType: Self.transientType)
        board.writeObjects([item])
        let ours = board.changeCount
        var stop = interrupted(pin)
        if stop == nil {
            postKey(CGKeyCode(kVK_ANSI_V), flags: .maskCommand)
            usleep(400_000)
        }
        if board.changeCount == ours {
            board.clearContents()
            let items = concealed ? [] : saved.filter { !$0.isEmpty }.map { types -> NSPasteboardItem in
                let restored = NSPasteboardItem()
                for (type, data) in types { restored.setData(data, forType: type) }
                return restored
            }
            if !items.isEmpty { board.writeObjects(items) }
        }
        if let stop { return stop }
        if request.bool("submit") {
            stop = interrupted(pin)
            if let stop { return stop }
            postKey(CGKeyCode(kVK_Return), flags: [])
        }
        return ["ok": true, "pasted": text.count]
    }

    /// Reads or sets the clipboard's text. What a password manager marked
    /// concealed is never read.
    func clipboard(_ request: AXRequest) -> [String: Any] {
        let board = NSPasteboard.general
        if request.string("action") == "set" {
            board.clearContents()
            board.setString(request.args["text"] as? String ?? "", forType: .string)
            return ["ok": true]
        }
        if board.types?.contains(Self.concealedType) == true {
            return fail("CONCEALED", "The clipboard holds something marked private (a password manager put it there), so Flow doesn't read it.")
        }
        return ["ok": true, "text": board.string(forType: .string) ?? ""]
    }

    // MARK: Screenshots

    /// The app's front window (or the whole main display) as a JPEG, at most
    /// 1440 px on its long side. `originX/originY` (points) and `scale`
    /// (image pixels per point) map a pixel in it back to the screen.
    func screenshot(_ request: AXRequest) -> [String: Any] {
        guard CGPreflightScreenCaptureAccess() else {
            return fail("SCREEN_RECORDING_DENIED", "Collabute needs Screen Recording permission for screenshots (System Settings → Privacy & Security → Screen & System Audio Recording).")
        }
        guard #available(macOS 14.0, *) else { return fail("FAILED", "Screenshots need macOS 14 or later.") }
        let wholeScreen = request.string("display") != nil
        var target: NSRunningApplication?
        if !wholeScreen {
            if let name = request.app {
                guard let found = findApp(name) else { return missingApp(name) }
                target = found
            } else {
                target = frontApp()
            }
            guard let app = target else { return fail("APP_NOT_FOUND", "No app is in front.") }
            if isCollabute(app) {
                return fail("COLLABUTE_WINDOW", "That's Collabute itself; Flow doesn't look at its own windows.")
            }
            if let refusal = passwordManagerRefusal(app) { return refusal }
        }
        var axFrame: CGRect?
        var title = ""
        if let app = target, AXIsProcessTrusted(), let window = window(of: app) {
            axFrame = frame(window)
            title = string(window, kAXTitleAttribute) ?? ""
        }
        let box = Box<[String: Any]>()
        let done = DispatchSemaphore(value: 0)
        let pid = target?.processIdentifier
        let own = selfPids
        Task.detached {
            box.value = await AXBridge.capture(pid: pid, axFrame: axFrame, excluding: own)
            done.signal()
        }
        guard done.wait(timeout: .now() + 15) == .success, var result = box.value else {
            return fail("TIMEOUT", "The screenshot took too long.")
        }
        if result["ok"] as? Bool == true {
            result["app"] = target?.localizedName ?? "Screen"
            result["windowTitle"] = String(title.prefix(300))
        }
        return result
    }

    @available(macOS 14.0, *)
    static func capture(pid: pid_t?, axFrame: CGRect?, excluding: Set<pid_t>) async -> [String: Any] {
        do {
            let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
            let filter: SCContentFilter
            let rect: CGRect
            if let pid {
                let windows = content.windows.filter {
                    $0.owningApplication?.processID == pid && $0.windowLayer == 0 && $0.frame.width > 40 && $0.frame.height > 40
                }
                let same = { (a: CGRect, b: CGRect) in
                    abs(a.minX - b.minX) < 4 && abs(a.minY - b.minY) < 4 && abs(a.width - b.width) < 4 && abs(a.height - b.height) < 4
                }
                let match = axFrame.flatMap { wanted in windows.first { same($0.frame, wanted) } }
                guard let window = match ?? windows.max(by: { $0.frame.width * $0.frame.height < $1.frame.width * $1.frame.height }) else {
                    return ["ok": false, "code": "NO_WINDOW", "error": "That app has no window on screen. Bring it to the front first."]
                }
                filter = SCContentFilter(desktopIndependentWindow: window)
                rect = window.frame
            } else {
                guard let display = content.displays.first(where: { $0.displayID == CGMainDisplayID() }) ?? content.displays.first else {
                    return ["ok": false, "code": "FAILED", "error": "No display to capture."]
                }
                // Not the notch, Collabute's own windows, or a password manager's.
                let mine = content.windows.filter { window in
                    guard let owner = window.owningApplication else { return false }
                    return excluding.contains(owner.processID) || AXBridge.isPasswordManager(bundleId: owner.bundleIdentifier)
                }
                filter = SCContentFilter(display: display, excludingWindows: mine)
                rect = display.frame
            }
            let size = screenshotSize(points: rect.size, pixelsPerPoint: CGFloat(filter.pointPixelScale), maxLongSide: 1440)
            let configuration = SCStreamConfiguration()
            configuration.width = size.width
            configuration.height = size.height
            configuration.showsCursor = false
            if pid != nil { configuration.ignoreShadowsSingleWindow = true }
            let image = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: configuration)
            guard let jpeg = NSBitmapImageRep(cgImage: image).representation(using: .jpeg, properties: [.compressionFactor: 0.7]) else {
                return ["ok": false, "code": "FAILED", "error": "Couldn't encode the screenshot."]
            }
            return [
                "ok": true,
                "image": jpeg.base64EncodedString(),
                "mimeType": "image/jpeg",
                "width": image.width,
                "height": image.height,
                "scale": Double(image.width) / Double(max(rect.width, 1)),
                "originX": Double(rect.minX),
                "originY": Double(rect.minY),
            ]
        } catch {
            return ["ok": false, "code": "FAILED", "error": "Couldn't take the screenshot: \(error.localizedDescription)"]
        }
    }
}

/// The image size for a capture: the content's own pixels, shrunk so the
/// long side is at most `maxLongSide`.
func screenshotSize(points: CGSize, pixelsPerPoint: CGFloat, maxLongSide: CGFloat) -> (width: Int, height: Int) {
    let pixelWidth = points.width * max(pixelsPerPoint, 1)
    let pixelHeight = points.height * max(pixelsPerPoint, 1)
    let shrink = min(1, maxLongSide / max(pixelWidth, pixelHeight, 1))
    return (max(1, Int((pixelWidth * shrink).rounded())), max(1, Int((pixelHeight * shrink).rounded())))
}
