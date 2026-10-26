import AppKit
import ApplicationServices

/// A request from Electron for Flow's agents in computer mode:
///
///     {"type":"ax","ax":{"id":"r1","op":"tree","app":"Safari"}}
///
/// Answered on stdout as `{"type":"ax_result","id":"r1","ok":true,…}`.
struct AXRequest: Decodable {
    let id: String
    /// apps | open | tree | describe | press | set_value | mouse | trusted
    let op: String
    /// App name ("Safari") or bundle id ("com.apple.Safari").
    let app: String?
    /// An element number from the last tree, e.g. "e12".
    let ref: String?
    let value: String?
    /// open: a URL to open in `app`.
    let url: String?
    let maxNodes: Int?
}

/// Reads and drives other apps through the Accessibility API only. Pressing
/// is AXPress and filling is setting AXValue, so the cursor never moves,
/// nothing is typed into whatever has focus, and the user can keep working.
/// Password fields are listed but never filled or read.
final class AXBridge {
    private var refs: [String: AXUIElement] = [:]
    private let queue = DispatchQueue(label: "collabute.ax")

    func handle(_ request: AXRequest) {
        queue.async {
            var reply = self.run(request)
            reply["type"] = "ax_result"
            reply["id"] = request.id
            Outbound.send(reply)
        }
    }

    private func fail(_ code: String, _ message: String) -> [String: Any] {
        ["ok": false, "code": code, "error": message]
    }

    private func run(_ request: AXRequest) -> [String: Any] {
        switch request.op {
        case "trusted":
            return ["ok": true, "trusted": AXIsProcessTrusted()]
        case "mouse":
            let point = NSEvent.mouseLocation
            // Seconds since the physical mouse or trackpad last moved. Software
            // moves (CGEventPost, cliclick) don't count, so a cursor that moved
            // while this stayed high was moved by software.
            let hid = CGEventSourceStateID.hidSystemState
            let handIdle = [CGEventType.mouseMoved, .leftMouseDragged, .rightMouseDragged, .leftMouseDown]
                .map { CGEventSource.secondsSinceLastEventType(hid, eventType: $0) }
                .min() ?? .infinity
            return ["ok": true, "x": Double(point.x), "y": Double(point.y), "handIdle": handIdle]
        case "apps":
            let front = NSWorkspace.shared.frontmostApplication?.processIdentifier
            let apps = NSWorkspace.shared.runningApplications
                .filter { $0.activationPolicy == .regular }
                .map { app -> [String: Any] in
                    [
                        "name": app.localizedName ?? "",
                        "bundleId": app.bundleIdentifier ?? "",
                        "frontmost": app.processIdentifier == front,
                    ]
                }
            return ["ok": true, "apps": apps]
        case "open":
            return open(request)
        default:
            break
        }

        // While the screen is locked, macOS hides every window from Accessibility.
        if let session = CGSessionCopyCurrentDictionary() as? [String: Any],
           (session["CGSSessionScreenIsLocked"] as? Bool) == true || (session["CGSSessionScreenIsLocked"] as? Int) == 1 {
            return fail("SCREEN_LOCKED", "The Mac is locked, so apps can't be read or used until the user unlocks it.")
        }
        guard AXIsProcessTrusted() else {
            return fail("ACCESSIBILITY_DENIED", "Collabute needs Accessibility permission (System Settings → Privacy & Security → Accessibility).")
        }
        switch request.op {
        case "tree":
            return tree(request)
        case "describe", "press", "set_value":
            guard let ref = request.ref, let element = refs[ref] else {
                return fail("UNKNOWN_REF", "No element \(request.ref ?? "") in the last read. Read the app again.")
            }
            if request.op == "describe" { return ["ok": true] .merging(describe(element)) { a, _ in a } }
            if request.op == "press" { return press(element) }
            return setValue(element, request.value ?? "")
        default:
            return fail("UNKNOWN_OP", "Unknown op \(request.op)")
        }
    }

    // MARK: Apps

    private func findApp(_ name: String) -> NSRunningApplication? {
        let wanted = name.lowercased()
        return NSWorkspace.shared.runningApplications.first {
            $0.bundleIdentifier?.lowercased() == wanted || $0.localizedName?.lowercased() == wanted
        }
    }

    private func appURL(_ name: String) -> URL? {
        if let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: name) { return url }
        let file = name.hasSuffix(".app") ? name : "\(name).app"
        for dir in ["/Applications", "/System/Applications", "/System/Applications/Utilities", "/Applications/Utilities", NSHomeDirectory() + "/Applications"] {
            let path = "\(dir)/\(file)"
            if FileManager.default.fileExists(atPath: path) { return URL(fileURLWithPath: path) }
        }
        return nil
    }

    /// Opens an app (or a URL in it) without bringing it in front of the user's work.
    private func open(_ request: AXRequest) -> [String: Any] {
        guard let name = request.app, let appURL = appURL(name) else {
            return fail("APP_NOT_FOUND", "No app called \(request.app ?? "") on this Mac.")
        }
        let configuration = NSWorkspace.OpenConfiguration()
        configuration.activates = false
        let done = DispatchSemaphore(value: 0)
        var failure: String?
        if let raw = request.url {
            guard let url = URL(string: raw), ["http", "https"].contains(url.scheme?.lowercased() ?? "") else {
                return fail("BAD_URL", "Only http and https links can be opened.")
            }
            NSWorkspace.shared.open([url], withApplicationAt: appURL, configuration: configuration) { _, error in
                failure = error?.localizedDescription
                done.signal()
            }
        } else {
            NSWorkspace.shared.openApplication(at: appURL, configuration: configuration) { _, error in
                failure = error?.localizedDescription
                done.signal()
            }
        }
        _ = done.wait(timeout: .now() + 15)
        if let failure { return fail("OPEN_FAILED", failure) }
        return ["ok": true, "app": appURL.deletingPathExtension().lastPathComponent]
    }

    // MARK: Reading

    private func attribute(_ element: AXUIElement, _ name: String) -> AnyObject? {
        var value: AnyObject?
        return AXUIElementCopyAttributeValue(element, name as CFString, &value) == .success ? value : nil
    }

    private func string(_ element: AXUIElement, _ name: String) -> String? {
        guard let value = attribute(element, name) else { return nil }
        if let text = value as? String { return text.isEmpty ? nil : text }
        if let number = value as? NSNumber { return number.stringValue }
        return nil
    }

    private func isSecure(_ element: AXUIElement) -> Bool {
        string(element, kAXSubroleAttribute) == "AXSecureTextField"
            || string(element, kAXRoleAttribute) == "AXSecureTextField"
    }

    private func label(_ element: AXUIElement) -> String {
        for name in [kAXTitleAttribute, kAXDescriptionAttribute, "AXPlaceholderValue", kAXHelpAttribute] {
            if let text = string(element, name) { return text }
        }
        if let titleElement = attribute(element, kAXTitleUIElementAttribute) {
            if let text = string(titleElement as! AXUIElement, kAXValueAttribute) { return text }
        }
        return ""
    }

    private func actions(_ element: AXUIElement) -> [String] {
        var names: CFArray?
        guard AXUIElementCopyActionNames(element, &names) == .success, let list = names as? [String] else { return [] }
        return list
    }

    private func describe(_ element: AXUIElement) -> [String: Any] {
        let role = string(element, kAXRoleAttribute) ?? "AXUnknown"
        var info: [String: Any] = ["role": isSecure(element) ? "AXSecureTextField" : role, "label": label(element)]
        if !isSecure(element), let value = string(element, kAXValueAttribute) {
            info["value"] = String(value.prefix(300))
        }
        return info
    }

    private static let editable: Set<String> = ["AXTextField", "AXTextArea", "AXComboBox", "AXSearchField", "AXSecureTextField"]
    private static let containers: Set<String> = ["AXGroup", "AXSplitGroup", "AXScrollArea", "AXLayoutArea", "AXSplitter", "AXUnknown", "AXList", "AXOutline", "AXTable", "AXRow", "AXColumn", "AXToolbar", "AXTabGroup", "AXWebArea", "AXSheet", "AXDrawer"]

    /// The app's front window as numbered lines: `[e3] AXButton "Save"`.
    private func tree(_ request: AXRequest) -> [String: Any] {
        guard let name = request.app else { return fail("NO_APP", "Say which app to read.") }
        guard let running = findApp(name) else {
            return fail("APP_NOT_RUNNING", "\(name) isn't open. Open it first.")
        }
        let root = AXUIElementCreateApplication(running.processIdentifier)
        AXUIElementSetMessagingTimeout(root, 3)
        // A background app may answer "focused window" with itself; only real windows count.
        let isWindow = { (element: AXUIElement) in self.string(element, kAXRoleAttribute) == "AXWindow" }
        var candidates: [AXUIElement] = []
        if let focused = attribute(root, kAXFocusedWindowAttribute) { candidates.append(focused as! AXUIElement) }
        if let main = attribute(root, kAXMainWindowAttribute) { candidates.append(main as! AXUIElement) }
        if let all = attribute(root, kAXWindowsAttribute) as? [AXUIElement] { candidates += all }
        guard let window = candidates.first(where: isWindow) else {
            return fail("NO_WINDOW", "\(running.localizedName ?? name) has no open window.")
        }

        refs.removeAll()
        let maxNodes = min(max(request.maxNodes ?? 400, 20), 1500)
        var lines: [String] = []
        var count = 0
        var truncated = false
        // Some apps list an ancestor among an element's children; never walk one twice.
        var seen: [Int: [AXUIElement]] = [:]
        func firstVisit(_ element: AXUIElement) -> Bool {
            let hash = Int(CFHash(element))
            if seen[hash, default: []].contains(where: { CFEqual($0, element) }) { return false }
            seen[hash, default: []].append(element)
            return true
        }

        func walk(_ element: AXUIElement, depth: Int) {
            guard depth < 40, firstVisit(element) else { return }
            let role0 = string(element, kAXRoleAttribute)
            if role0 == "AXApplication" || role0 == "AXMenuBar" { return }
            if count >= maxNodes { truncated = true; return }
            let role = string(element, kAXRoleAttribute) ?? "AXUnknown"
            let secure = isSecure(element)
            let text = label(element)
            let value = secure ? nil : string(element, kAXValueAttribute)
            let pressable = actions(element).contains(kAXPressAction as String)
            let interesting = secure || Self.editable.contains(role) || pressable
                || (role == "AXStaticText" && value != nil)
                || (!Self.containers.contains(role) && !text.isEmpty)
            if interesting {
                count += 1
                let ref = "e\(count)"
                refs[ref] = element
                var line = "\(String(repeating: "  ", count: min(depth, 8)))[\(ref)] \(secure ? "AXSecureTextField" : role)"
                if !text.isEmpty { line += " \"\(String(text.prefix(120)))\"" }
                if secure {
                    line += " (password: never filled)"
                } else if let value, value != text {
                    // A labelled display ("Edit field") still shows what it says.
                    line += " value=\"\(String(value.replacingOccurrences(of: "\n", with: " ").prefix(200)))\""
                }
                if let enabled = attribute(element, kAXEnabledAttribute) as? Bool, !enabled { line += " (disabled)" }
                lines.append(line)
            }
            guard let children = attribute(element, kAXChildrenAttribute) as? [AXUIElement] else { return }
            for child in children { walk(child, depth: depth + 1) }
        }
        walk(window, depth: 0)

        var text = lines.joined(separator: "\n")
        if text.count > 30_000 { text = String(text.prefix(30_000)); truncated = true }
        return [
            "ok": true,
            "app": running.localizedName ?? name,
            "window": string(window, kAXTitleAttribute) ?? "",
            "elements": count,
            "truncated": truncated,
            "tree": text,
        ]
    }

    // MARK: Acting

    private func press(_ element: AXUIElement) -> [String: Any] {
        let info = describe(element)
        let result = AXUIElementPerformAction(element, kAXPressAction as CFString)
        guard result == .success else {
            return fail("PRESS_FAILED", "Couldn't press it (\(result.rawValue)).")
        }
        return ["ok": true, "pressed": info["label"] ?? "", "role": info["role"] ?? ""]
    }

    private func setValue(_ element: AXUIElement, _ value: String) -> [String: Any] {
        if isSecure(element) {
            return fail("SECURE_FIELD", "That's a password field. Ask the user to fill it.")
        }
        var settable: DarwinBoolean = false
        AXUIElementIsAttributeSettable(element, kAXValueAttribute as CFString, &settable)
        guard settable.boolValue else {
            return fail("NOT_EDITABLE", "That element can't be filled.")
        }
        AXUIElementSetAttributeValue(element, kAXFocusedAttribute as CFString, kCFBooleanTrue)
        let result = AXUIElementSetAttributeValue(element, kAXValueAttribute as CFString, value as CFString)
        guard result == .success else {
            return fail("SET_FAILED", "Couldn't fill it (\(result.rawValue)).")
        }
        return ["ok": true, "value": String((string(element, kAXValueAttribute) ?? value).prefix(300))]
    }
}
