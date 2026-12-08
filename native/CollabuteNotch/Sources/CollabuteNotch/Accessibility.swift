import AppKit
import ApplicationServices

/// A request from Electron to read or drive the user's Mac apps, for Flow
/// and for Flow's agents in computer mode:
///
///     {"type":"ax","ax":{"id":"r1","op":"read","app":"Safari"}}
///
/// Answered on stdout as `{"type":"ax_result","id":"r1","ok":true,…}`.
/// The arguments stay a JSON object: each op reads the ones it needs.
struct AXRequest {
    let id: String
    /// apps | frontmost | open | activate | tree | read | describe | press |
    /// set_value | hit | click | type | key | paste | clipboard | scroll |
    /// drag | menu | focus_info | screenshot | mouse | trusted | cancel
    let op: String
    let args: [String: Any]

    init(id: String, op: String, args: [String: Any] = [:]) {
        self.id = id
        self.op = op
        self.args = args
    }

    /// The request in one stdin line; nil when the line isn't an "ax" message.
    init?(line: String) {
        guard line.contains("\"ax\""),
              let data = line.data(using: .utf8),
              let object = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              object["type"] as? String == "ax",
              let ax = object["ax"] as? [String: Any],
              let id = ax["id"] as? String, !id.isEmpty,
              let op = ax["op"] as? String, !op.isEmpty
        else { return nil }
        self.init(id: id, op: op, args: ax)
    }

    func string(_ key: String) -> String? {
        guard let text = args[key] as? String, !text.isEmpty else { return nil }
        return text
    }

    func double(_ key: String) -> Double? { (args[key] as? NSNumber)?.doubleValue }
    func int(_ key: String) -> Int? { (args[key] as? NSNumber)?.intValue }
    func bool(_ key: String) -> Bool { (args[key] as? NSNumber)?.boolValue ?? false }
    func strings(_ key: String) -> [String] { (args[key] as? [Any])?.compactMap { $0 as? String } ?? [] }

    /// App name ("Safari") or bundle id ("com.apple.Safari").
    var app: String? { string("app") }
    /// An element number from the last read, e.g. "e12".
    var ref: String? { string("ref") }
    var value: String? { args["value"] as? String }
    /// open: a URL to open in `app`.
    var url: String? { string("url") }
    var maxNodes: Int? { int("maxNodes") }
    /// Whose element numbers: Flow's own calls and each agent run keep
    /// their own. "" for callers that don't say (the agents' `tree`).
    var session: String { string("session") ?? "" }
}

/// Reads and drives other apps: the Accessibility API for reading, pressing
/// and filling, and real mouse and keyboard events (MacControl.swift) when
/// Flow clicks, types or scrolls. Password fields are listed but never filled
/// or read.
final class AXBridge {
    /// Element numbers from the last read, per session.
    var refs: [String: [String: AXUIElement]] = [:]
    private var refOrder: [String] = []
    let queue = DispatchQueue(label: "collabute.ax")
    /// Calls Electron gave up on (timed out): typing stops at its next chunk.
    let cancelled = TokenSet()
    /// The app the user last had in front other than Collabute, for when
    /// Collabute itself is in front (its window, the notch).
    var lastFront: pid_t?
    /// Apps whose web content was already switched on for Accessibility.
    var webEnabled: Set<pid_t> = []
    /// This helper and the Collabute app that runs it.
    let selfPids: Set<pid_t> = [getpid(), getppid()]

    init() {
        if let front = NSWorkspace.shared.frontmostApplication, !isCollabute(front) {
            lastFront = front.processIdentifier
        }
        NSWorkspace.shared.notificationCenter.addObserver(
            forName: NSWorkspace.didActivateApplicationNotification, object: nil, queue: nil
        ) { [weak self] note in
            guard let self,
                  let app = note.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication,
                  !self.isCollabute(app)
            else { return }
            let pid = app.processIdentifier
            self.queue.async { self.lastFront = pid }
        }
    }

    func handle(_ request: AXRequest) {
        // These two answer at once, never behind a long read or typing on the queue.
        switch request.op {
        case "cancel":
            if let token = request.string("token") { cancelled.insert(token) }
            reply(request, ["ok": true])
            return
        case "trusted":
            reply(request, trustedState())
            return
        default:
            break
        }
        queue.async { self.reply(request, self.run(request)) }
    }

    private func reply(_ request: AXRequest, _ body: [String: Any]) {
        var body = body
        body["type"] = "ax_result"
        body["id"] = request.id
        Outbound.send(body)
    }

    /// Permissions and the lock. Screenshots need macOS 14, so below it
    /// Screen Recording counts as off.
    func trustedState() -> [String: Any] {
        var screenRecording = false
        if #available(macOS 14.0, *) { screenRecording = CGPreflightScreenCaptureAccess() }
        return ["ok": true, "trusted": AXIsProcessTrusted(), "screenRecording": screenRecording, "locked": screenLocked()]
    }

    func storeRefs(_ found: [String: AXUIElement], session: String) {
        refs[session] = found
        refOrder.removeAll { $0 == session }
        refOrder.append(session)
        while refOrder.count > 16 { refs.removeValue(forKey: refOrder.removeFirst()) }
    }

    func element(_ request: AXRequest) -> AXUIElement? {
        guard let ref = request.ref else { return nil }
        return refs[request.session]?[ref]
    }

    func fail(_ code: String, _ message: String) -> [String: Any] {
        ["ok": false, "code": code, "error": message]
    }

    /// Set when the call this op belongs to ran out of time: it must not act any more.
    func stale(_ request: AXRequest) -> [String: Any]? {
        cancelled.contains(request.string("token"))
            ? fail("CANCELLED", "Stopped: the call ran out of time.")
            : nil
    }

    func screenLocked() -> Bool {
        guard let session = CGSessionCopyCurrentDictionary() as? [String: Any] else { return false }
        return (session["CGSSessionScreenIsLocked"] as? Bool) == true || (session["CGSSessionScreenIsLocked"] as? Int) == 1
    }

    private func run(_ request: AXRequest) -> [String: Any] {
        // An op queued behind others for a call that has since timed out does nothing.
        if let stop = stale(request) { return stop }
        switch request.op {
        case "trusted":
            return trustedState()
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
            return apps(windows: !request.bool("noWindows"))
        case "frontmost":
            return frontmost()
        case "open":
            return open(request)
        default:
            break
        }

        // While the screen is locked, macOS hides every window from Accessibility.
        if screenLocked() {
            return fail("SCREEN_LOCKED", "The Mac is locked, so apps can't be read or used until the user unlocks it.")
        }
        // A screenshot needs Screen Recording, not Accessibility; the clipboard neither.
        if request.op == "screenshot" { return screenshot(request) }
        if request.op == "clipboard" { return clipboard(request) }
        guard AXIsProcessTrusted() else {
            return fail("ACCESSIBILITY_DENIED", "Collabute needs Accessibility permission (System Settings → Privacy & Security → Accessibility).")
        }
        switch request.op {
        case "tree":
            return tree(request, legacy: true)
        case "read":
            return tree(request, legacy: false)
        case "describe", "press", "set_value":
            guard let element = element(request) else {
                return fail("UNKNOWN_REF", "No element \(request.ref ?? "") in the last read. Read the app again.")
            }
            if request.op == "describe" { return ["ok": true].merging(pressInfo(element)) { a, _ in a }.merging(describe(element)) { a, _ in a } }
            if let stop = stale(request) { return stop }
            if request.op == "press" { return press(element, fallbackClick: request.bool("fallbackClick")) }
            return setValue(element, request.value ?? "")
        default:
            return control(request)
        }
    }

    // MARK: Apps

    func isCollabute(_ app: NSRunningApplication) -> Bool {
        if selfPids.contains(app.processIdentifier) { return true }
        return (app.bundleIdentifier ?? "").lowercased().hasPrefix("com.collabute")
    }

    /// Password managers: never read, captured or clicked by Flow.
    static let passwordManagerBundles = [
        "com.1password.", "com.agilebits.", "com.bitwarden.", "com.dashlane.", "com.keepersecurity.",
        "com.lastpass.", "com.apple.passwords", "com.apple.keychainaccess",
    ]

    static func isPasswordManager(bundleId: String?) -> Bool {
        let bundle = (bundleId ?? "").lowercased()
        guard !bundle.isEmpty else { return false }
        return passwordManagerBundles.contains { bundle == $0 || bundle.hasPrefix($0) }
    }

    func passwordManagerRefusal(_ app: NSRunningApplication) -> [String: Any]? {
        guard Self.isPasswordManager(bundleId: app.bundleIdentifier) else { return nil }
        return fail("SECURE_FIELD", "\(app.localizedName ?? "That app") is a password manager, and Flow doesn't read or look at it.")
    }

    /// An app's name or bundle id as given: never a path.
    static func isSafeAppName(_ name: String) -> Bool {
        !name.isEmpty && !name.contains("/") && !name.contains("..") && !name.contains("\0")
    }

    /// The app in front, or the last one before Collabute came forward.
    func frontApp() -> NSRunningApplication? {
        if let front = NSWorkspace.shared.frontmostApplication, !isCollabute(front) { return front }
        if let pid = lastFront, let app = NSRunningApplication(processIdentifier: pid), !app.isTerminated {
            return app
        }
        return nil
    }

    /// An open app by name or bundle id: an exact match (case aside) first,
    /// then a name that starts with or contains it, only when just one app does.
    func findApp(_ name: String) -> NSRunningApplication? {
        let wanted = Self.appKey(name)
        guard !wanted.isEmpty, Self.isSafeAppName(name) else { return nil }
        let running = NSWorkspace.shared.runningApplications.filter { !$0.isTerminated }
        let exact = running.filter {
            $0.bundleIdentifier?.lowercased() == wanted || Self.appKey($0.localizedName ?? "") == wanted
        }
        if let app = exact.first(where: { $0.activationPolicy == .regular }) ?? exact.first { return app }
        // "Chrome" for Google Chrome, "Teams" for Microsoft Teams, but never a guess between two.
        let prefixed = fuzzyApps(wanted, prefix: true)
        if !prefixed.isEmpty { return prefixed.count == 1 ? prefixed[0] : nil }
        let containing = fuzzyApps(wanted, prefix: false)
        return containing.count == 1 ? containing[0] : nil
    }

    static func appKey(_ name: String) -> String {
        var key = name.trimmingCharacters(in: .whitespaces).lowercased()
        if key.hasSuffix(".app") { key.removeLast(4) }
        return key
    }

    /// Open apps whose name starts with (or contains) `wanted`, one per app.
    private func fuzzyApps(_ wanted: String, prefix: Bool) -> [NSRunningApplication] {
        var seen: Set<String> = []
        return NSWorkspace.shared.runningApplications.filter { app in
            guard !app.isTerminated, app.activationPolicy == .regular else { return false }
            let name = Self.appKey(app.localizedName ?? "")
            guard prefix ? name.hasPrefix(wanted) : name.contains(wanted) else { return false }
            return seen.insert(app.bundleIdentifier ?? name).inserted
        }
    }

    /// Why `name` didn't find one app: not open, or more than one fits.
    func missingApp(_ name: String) -> [String: Any] {
        let wanted = Self.appKey(name)
        var options = fuzzyApps(wanted, prefix: true)
        if options.isEmpty { options = fuzzyApps(wanted, prefix: false) }
        if options.count > 1 {
            let names = options.compactMap(\.localizedName).prefix(8).joined(separator: ", ")
            return fail("APP_NOT_FOUND", "\(name) could be \(names). Say which.")
        }
        return fail("APP_NOT_FOUND", "\(name) isn't open.")
    }

    /// An installed app by bundle id (through NSWorkspace) or by its name
    /// among the apps in the Applications folders, case aside. Never a path:
    /// a name with "/" or ".." finds nothing, and only listed apps are returned.
    func appURL(_ name: String) -> URL? {
        guard Self.isSafeAppName(name) else { return nil }
        if let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: name) { return url }
        let wanted = (name.lowercased().hasSuffix(".app") ? name : "\(name).app").lowercased()
        let dirs = ["/Applications", "/System/Applications", "/System/Applications/Utilities", "/Applications/Utilities", NSHomeDirectory() + "/Applications"]
        for dir in dirs {
            guard let names = try? FileManager.default.contentsOfDirectory(atPath: dir) else { continue }
            if let match = names.first(where: { $0.lowercased() == wanted }) {
                let url = URL(fileURLWithPath: dir).appendingPathComponent(match)
                if Bundle(url: url)?.bundleIdentifier != nil { return url }
            }
        }
        return nil
    }

    /// The front window of an app: focused, then main, then any.
    func window(of app: NSRunningApplication) -> AXUIElement? {
        let root = AXUIElementCreateApplication(app.processIdentifier)
        AXUIElementSetMessagingTimeout(root, 3)
        // A background app may answer "focused window" with itself; only real windows count.
        let isWindow = { (element: AXUIElement) in self.string(element, kAXRoleAttribute) == "AXWindow" }
        var candidates: [AXUIElement] = []
        if let focused = attribute(root, kAXFocusedWindowAttribute) { candidates.append(focused as! AXUIElement) }
        if let main = attribute(root, kAXMainWindowAttribute) { candidates.append(main as! AXUIElement) }
        if let all = attribute(root, kAXWindowsAttribute) as? [AXUIElement] { candidates += all }
        return candidates.first(where: isWindow)
    }

    func windowTitles(of app: NSRunningApplication) -> [String] {
        let root = AXUIElementCreateApplication(app.processIdentifier)
        AXUIElementSetMessagingTimeout(root, 1)
        guard let all = attribute(root, kAXWindowsAttribute) as? [AXUIElement] else { return [] }
        return all.compactMap { string($0, kAXTitleAttribute) }.prefix(20).map { String($0.prefix(200)) }
    }

    private func apps(windows: Bool) -> [String: Any] {
        let front = frontApp()?.processIdentifier
        let trusted = windows && AXIsProcessTrusted() && !screenLocked()
        let apps = NSWorkspace.shared.runningApplications
            .filter { $0.activationPolicy == .regular && !isCollabute($0) }
            .map { app -> [String: Any] in
                var entry: [String: Any] = [
                    "name": app.localizedName ?? "",
                    "bundleId": app.bundleIdentifier ?? "",
                    "frontmost": app.processIdentifier == front,
                ]
                if trusted { entry["windows"] = windowTitles(of: app) }
                return entry
            }
        let frontName = apps.first { $0["frontmost"] as? Bool == true }?["name"] ?? ""
        return ["ok": true, "apps": apps, "frontmostApp": frontName]
    }

    /// The front app (other than Collabute) and its window's title, and
    /// whether Collabute itself has the keyboard right now.
    func frontmost() -> [String: Any] {
        let collabuteInFront = NSWorkspace.shared.frontmostApplication.map(isCollabute) ?? false
        guard let app = frontApp() else { return ["ok": true, "app": "", "windowTitle": "", "collabuteInFront": collabuteInFront] }
        var title = ""
        if AXIsProcessTrusted(), !screenLocked(), let window = window(of: app) {
            title = string(window, kAXTitleAttribute) ?? ""
        }
        return [
            "ok": true,
            "app": app.localizedName ?? "",
            "bundleId": app.bundleIdentifier ?? "",
            "pid": Int(app.processIdentifier),
            "windowTitle": String(title.prefix(300)),
            "collabuteInFront": collabuteInFront,
        ]
    }

    /// Opens an app (or a URL in it). `activate` brings it to the front;
    /// without it, it opens behind the user's work.
    private func open(_ request: AXRequest) -> [String: Any] {
        guard let name = request.app else { return fail("APP_NOT_FOUND", "Say which app to open.") }
        let running = findApp(name)
        if let running, isCollabute(running) {
            return fail("COLLABUTE_WINDOW", "That's Collabute itself; Flow doesn't act on its own windows.")
        }
        guard let appURL = running?.bundleURL ?? appURL(name) else {
            return fail("APP_NOT_FOUND", "No app called \(name) on this Mac.")
        }
        if let stop = stale(request) { return stop }
        let activate = request.bool("activate")
        let configuration = NSWorkspace.OpenConfiguration()
        configuration.activates = activate
        let done = DispatchSemaphore(value: 0)
        let box = Box<String>()
        if let raw = request.url {
            guard let url = URL(string: raw), ["http", "https"].contains(url.scheme?.lowercased() ?? "") else {
                return fail("BAD_URL", "Only http and https links can be opened.")
            }
            NSWorkspace.shared.open([url], withApplicationAt: appURL, configuration: configuration) { _, error in
                box.value = error?.localizedDescription
                done.signal()
            }
        } else {
            NSWorkspace.shared.openApplication(at: appURL, configuration: configuration) { _, error in
                box.value = error?.localizedDescription
                done.signal()
            }
        }
        _ = done.wait(timeout: .now() + 15)
        if let failure = box.value { return fail("OPEN_FAILED", failure) }
        let appName = running?.localizedName ?? appURL.deletingPathExtension().lastPathComponent
        if activate, AXIsProcessTrusted() {
            // macOS can decline activation asked for by a background app; Accessibility can't be declined.
            for _ in 0..<30 {
                if let app = findApp(appName) ?? findApp(name), app.isFinishedLaunching {
                    bringToFront(app, window: nil)
                    break
                }
                usleep(100_000)
            }
        }
        return ["ok": true, "app": appName]
    }

    // MARK: Reading

    func attribute(_ element: AXUIElement, _ name: String) -> AnyObject? {
        var value: AnyObject?
        return AXUIElementCopyAttributeValue(element, name as CFString, &value) == .success ? value : nil
    }

    func string(_ element: AXUIElement, _ name: String) -> String? {
        guard let value = attribute(element, name) else { return nil }
        return Self.text(value)
    }

    static func text(_ value: AnyObject?) -> String? {
        if let text = value as? String { return text.isEmpty ? nil : text }
        if let number = value as? NSNumber, CFGetTypeID(number) != CFBooleanGetTypeID() { return number.stringValue }
        return nil
    }

    func isSecure(_ element: AXUIElement) -> Bool {
        string(element, kAXSubroleAttribute) == "AXSecureTextField"
            || string(element, kAXRoleAttribute) == "AXSecureTextField"
    }

    func label(_ element: AXUIElement) -> String {
        for name in [kAXTitleAttribute, kAXDescriptionAttribute, "AXPlaceholderValue", kAXHelpAttribute] {
            if let text = string(element, name) { return text }
        }
        if let titleElement = attribute(element, kAXTitleUIElementAttribute) {
            if let text = string(titleElement as! AXUIElement, kAXValueAttribute) { return text }
        }
        return ""
    }

    func actions(_ element: AXUIElement) -> [String] {
        var names: CFArray?
        guard AXUIElementCopyActionNames(element, &names) == .success, let list = names as? [String] else { return [] }
        return list
    }

    /// The element's frame in screen points (top-left origin), when it has one.
    func frame(_ element: AXUIElement) -> CGRect? {
        guard let position = attribute(element, kAXPositionAttribute), let size = attribute(element, kAXSizeAttribute) else { return nil }
        var point = CGPoint.zero
        var extent = CGSize.zero
        guard AXValueGetValue(position as! AXValue, .cgPoint, &point), AXValueGetValue(size as! AXValue, .cgSize, &extent) else { return nil }
        return CGRect(origin: point, size: extent)
    }

    func describe(_ element: AXUIElement) -> [String: Any] {
        let role = string(element, kAXRoleAttribute) ?? "AXUnknown"
        let secure = isSecure(element)
        var info: [String: Any] = ["role": secure ? "AXSecureTextField" : role, "label": label(element), "secure": secure]
        if !secure, let value = string(element, kAXValueAttribute) {
            info["value"] = String(value.prefix(300))
        }
        var pid: pid_t = 0
        if AXUIElementGetPid(element, &pid) == .success, let app = NSRunningApplication(processIdentifier: pid) {
            info["app"] = app.localizedName ?? ""
            info["bundleId"] = app.bundleIdentifier ?? ""
            info["pid"] = Int(pid)
            info["collabute"] = isCollabute(app)
        }
        if let rect = frame(element) {
            info["frame"] = ["x": Double(rect.minX), "y": Double(rect.minY), "width": Double(rect.width), "height": Double(rect.height)]
        }
        // A menu item: its path, so a click on it is held as choosing it would be.
        if role == "AXMenuItem" || role == "AXMenuBarItem" {
            var chain: [(role: String, title: String)] = []
            var current: AXUIElement? = element
            for _ in 0..<12 {
                guard let node = current else { break }
                chain.append((string(node, kAXRoleAttribute) ?? "", string(node, kAXTitleAttribute) ?? ""))
                current = attribute(node, kAXParentAttribute).map { $0 as! AXUIElement }
            }
            info["menuPath"] = AXBridge.menuTitles(chain)
        }
        // What a drag from it carries.
        if !secure, let selected = string(element, kAXSelectedTextAttribute), !selected.isEmpty {
            info["selectedText"] = String(selected.prefix(4_000))
        }
        return info
    }

    static let editable: Set<String> = ["AXTextField", "AXTextArea", "AXComboBox", "AXSearchField", "AXSecureTextField"]
    static let containers: Set<String> = ["AXGroup", "AXSplitGroup", "AXScrollArea", "AXLayoutArea", "AXSplitter", "AXUnknown", "AXList", "AXOutline", "AXTable", "AXRow", "AXColumn", "AXToolbar", "AXTabGroup", "AXWebArea", "AXSheet", "AXDrawer"]
    /// Browsers built on Chromium: their pages reach Accessibility only once asked.
    static let chromiumBrowsers = ["com.google.chrome", "com.brave.browser", "com.microsoft.edgemac", "company.thebrowser", "com.vivaldi.vivaldi", "com.operasoftware.opera", "org.chromium.chromium", "ai.perplexity.comet"]

    /// Electron and Chromium apps only expose their web content once an
    /// assistive app asks for it; the first read after waits for it to fill in.
    /// True when it was switched on just now, so a hit-test is worth repeating.
    @discardableResult
    func enableWebContent(_ app: NSRunningApplication) -> Bool {
        let pid = app.processIdentifier
        guard !webEnabled.contains(pid) else { return false }
        webEnabled.insert(pid)
        let root = AXUIElementCreateApplication(pid)
        let bundleId = (app.bundleIdentifier ?? "").lowercased()
        let electron = app.bundleURL.map {
            FileManager.default.fileExists(atPath: $0.appendingPathComponent("Contents/Frameworks/Electron Framework.framework").path)
        } ?? false
        let chromium = Self.chromiumBrowsers.contains { bundleId.hasPrefix($0) }
        guard electron || chromium else { return false }
        // Electron reads AXManualAccessibility; Chromium browsers AXEnhancedUserInterface
        // (only set on them: other apps animate windows oddly with it on).
        let name = electron ? "AXManualAccessibility" : "AXEnhancedUserInterface"
        if (attribute(root, name) as? Bool) == true { return false }
        if AXUIElementSetAttributeValue(root, name as CFString, kCFBooleanTrue) == .success {
            usleep(600_000)
            return true
        }
        return false
    }

    /// One element's attributes in a single round trip.
    func attributes(_ element: AXUIElement, _ names: [String]) -> [String: AnyObject] {
        var values: CFArray?
        guard AXUIElementCopyMultipleAttributeValues(element, names as CFArray, AXCopyMultipleAttributeOptions(rawValue: 0), &values) == .success,
              let list = values as? [AnyObject], list.count == names.count
        else { return [:] }
        var out: [String: AnyObject] = [:]
        for (name, value) in zip(names, list) {
            // Missing attributes come back as an AXValue holding an error.
            if CFGetTypeID(value) == AXValueGetTypeID(), AXValueGetType(value as! AXValue) == .axError { continue }
            out[name] = value
        }
        return out
    }

    private static let walkAttributes = [
        kAXRoleAttribute, kAXSubroleAttribute, kAXTitleAttribute, kAXDescriptionAttribute,
        kAXValueAttribute, "AXPlaceholderValue", kAXHelpAttribute, kAXEnabledAttribute, kAXChildrenAttribute,
    ] as [String]

    /// The app's front window as numbered lines: `[e3] AXButton "Save"`.
    /// `tree` is the agents' original read; `read` reads further (web
    /// content too), can filter by text, and answers in Flow's shape.
    private func tree(_ request: AXRequest, legacy: Bool) -> [String: Any] {
        let running: NSRunningApplication
        if let name = request.app {
            guard let found = findApp(name) else {
                if !legacy { return missingApp(name) }
                return fail("APP_NOT_RUNNING", "\(name) isn't open. Open it first.")
            }
            running = found
        } else if !legacy, let front = frontApp() {
            running = front
        } else {
            return fail(legacy ? "NO_APP" : "APP_NOT_FOUND", "Say which app to read.")
        }
        if isCollabute(running) {
            return fail("COLLABUTE_WINDOW", "That's Collabute itself; Flow doesn't read its own windows.")
        }
        if let refusal = passwordManagerRefusal(running) { return refusal }
        let name = running.localizedName ?? request.app ?? ""
        if !legacy { enableWebContent(running) }
        guard let window = window(of: running) else {
            return fail("NO_WINDOW", "\(name) has no open window.")
        }

        var found: [String: AXUIElement] = [:]
        let query = legacy ? nil : request.string("query")?.lowercased()
        let maxNodes = legacy
            ? min(max(request.maxNodes ?? 400, 20), 1500)
            : (query != nil ? 4000 : min(max(request.maxNodes ?? 1500, 20), 4000))
        let maxDepth = legacy ? 40 : 90
        let deadline = Date().addingTimeInterval(legacy ? 15 : 14)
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
            guard depth < maxDepth, firstVisit(element) else { return }
            if count >= maxNodes || Date() > deadline { truncated = true; return }
            let values = attributes(element, Self.walkAttributes)
            let role = Self.text(values[kAXRoleAttribute]) ?? "AXUnknown"
            if role == "AXApplication" || role == "AXMenuBar" { return }
            let subrole = Self.text(values[kAXSubroleAttribute])
            let secure = role == "AXSecureTextField" || subrole == "AXSecureTextField"
            var text = ""
            for key in [kAXTitleAttribute, kAXDescriptionAttribute, "AXPlaceholderValue", kAXHelpAttribute] as [String] {
                if let found = Self.text(values[key]) { text = found; break }
            }
            if text.isEmpty, Self.editable.contains(role) { text = label(element) }
            let value = secure ? nil : Self.text(values[kAXValueAttribute])
            let pressable = role != "AXStaticText" && actions(element).contains(kAXPressAction as String)
            let interesting = secure || Self.editable.contains(role) || pressable
                || (role == "AXStaticText" && value != nil)
                || (!Self.containers.contains(role) && !text.isEmpty)
            if interesting {
                count += 1
                let ref = "e\(count)"
                found[ref] = element
                var line = "\(String(repeating: "  ", count: min(depth, 8)))[\(ref)] \(secure ? "AXSecureTextField" : role)"
                if !text.isEmpty { line += " \"\(String(text.prefix(legacy ? 120 : 200)))\"" }
                if secure {
                    line += " (password: never filled)"
                } else if let value, value != text {
                    // A labelled display ("Edit field") still shows what it says.
                    line += " value=\"\(String(value.replacingOccurrences(of: "\n", with: " ").prefix(legacy ? 200 : 500)))\""
                }
                if let enabled = values[kAXEnabledAttribute] as? Bool, !enabled { line += " (disabled)" }
                if let query {
                    let haystack = "\(text) \(value ?? "")".lowercased()
                    if haystack.contains(query) { lines.append(line.trimmingCharacters(in: .whitespaces)) }
                } else {
                    lines.append(line)
                }
            }
            guard let children = values[kAXChildrenAttribute] as? [AXUIElement] else { return }
            for child in children { walk(child, depth: depth + 1) }
        }
        walk(window, depth: 0)
        storeRefs(found, session: request.session)

        var text = lines.joined(separator: "\n")
        let cap = legacy ? 30_000 : 60_000
        if text.count > cap { text = String(text.prefix(cap)); truncated = true }
        let title = string(window, kAXTitleAttribute) ?? ""
        if legacy {
            return ["ok": true, "app": name, "window": title, "elements": count, "truncated": truncated, "tree": text]
        }
        return ["ok": true, "app": name, "windowTitle": title, "elements": text, "count": count, "truncated": truncated]
    }

    // MARK: Acting

    private func press(_ element: AXUIElement, fallbackClick: Bool) -> [String: Any] {
        let info = describe(element)
        if info["collabute"] as? Bool == true {
            return fail("COLLABUTE_WINDOW", "That's Collabute itself; Flow doesn't act on its own windows.")
        }
        let result = AXUIElementPerformAction(element, kAXPressAction as CFString)
        if result == .success {
            return ["ok": true, "pressed": info["label"] ?? "", "role": info["role"] ?? ""]
        }
        // Not pressable through Accessibility (web divs, custom views): click its middle.
        if fallbackClick, let rect = frame(element), rect.width > 0, rect.height > 0 {
            postClick(at: CGPoint(x: rect.midX, y: rect.midY), button: .left, count: 1)
            return ["ok": true, "pressed": info["label"] ?? "", "role": info["role"] ?? "", "clicked": true]
        }
        return fail("PRESS_FAILED", "Couldn't press it (\(result.rawValue)).")
    }

    private func setValue(_ element: AXUIElement, _ value: String) -> [String: Any] {
        if isSecure(element) {
            return fail("SECURE_FIELD", "That's a password field. Ask the user to fill it.")
        }
        var pid: pid_t = 0
        if AXUIElementGetPid(element, &pid) == .success, let app = NSRunningApplication(processIdentifier: pid), isCollabute(app) {
            return fail("COLLABUTE_WINDOW", "That's Collabute itself; Flow doesn't act on its own windows.")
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

/// Tokens of calls that timed out, set from the stdin thread and read on
/// the AX queue. The oldest go first past `limit`; a call is long over by then.
final class TokenSet: @unchecked Sendable {
    private let lock = NSLock()
    private var tokens: Set<String> = []
    private var order: [String] = []
    private let limit: Int

    init(limit: Int = 500) {
        self.limit = limit
    }

    func insert(_ token: String) {
        lock.lock()
        defer { lock.unlock() }
        guard tokens.insert(token).inserted else { return }
        order.append(token)
        while order.count > limit { tokens.remove(order.removeFirst()) }
    }

    func contains(_ token: String?) -> Bool {
        guard let token else { return false }
        lock.lock()
        defer { lock.unlock() }
        return tokens.contains(token)
    }

    func remove(_ token: String?) {
        guard let token else { return }
        lock.lock()
        defer { lock.unlock() }
        if tokens.remove(token) != nil { order.removeAll { $0 == token } }
    }
}

/// A value a completion handler on another thread hands back.
final class Box<T>: @unchecked Sendable {
    var value: T?
}
