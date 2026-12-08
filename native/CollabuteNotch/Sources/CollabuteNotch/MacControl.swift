import AppKit
import ApplicationServices
import Carbon
import ScreenCaptureKit

/// What Flow does on the Mac the way a user would: real clicks, keys,
/// scrolls and drags (CGEvent), menus, bringing apps to the front, and
/// screenshots (ScreenCaptureKit). Points are screen points with the origin
/// at the main display's top-left, as CGEvent and Accessibility use them;
/// Electron maps screenshot pixels to them (src/main/services/mac-control).
extension AXBridge {
    func control(_ request: AXRequest) -> [String: Any] {
        switch request.op {
        case "hit": return hit(request)
        case "activate": return activate(request)
        case "click": return click(request)
        case "type": return typeText(request)
        case "key": return key(request)
        case "scroll": return scroll(request)
        case "drag": return drag(request)
        case "menu": return menu(request)
        case "focus_info": return focusInfo()
        default: return fail("UNKNOWN_OP", "Unknown op \(request.op)")
        }
    }

    // MARK: Looking

    /// What's at a point: the element, its app, and the labels from it up to
    /// the nearest pressable ancestor (a click on a button's text or icon
    /// presses the button).
    private func hit(_ request: AXRequest) -> [String: Any] {
        guard let x = request.double("x"), let y = request.double("y") else {
            return fail("INVALID_ARGS", "x and y are needed.")
        }
        let system = AXUIElementCreateSystemWide()
        AXUIElementSetMessagingTimeout(system, 2)
        var found: AXUIElement?
        guard AXUIElementCopyElementAtPosition(system, Float(x), Float(y), &found) == .success, let element = found else {
            return ["ok": true, "found": false, "labels": [String]()]
        }
        var info = describe(element)
        var labels: [String] = []
        var current: AXUIElement? = element
        for _ in 0..<6 {
            guard let node = current else { break }
            let role = string(node, kAXRoleAttribute) ?? ""
            if role == "AXWindow" || role == "AXApplication" { break }
            let text = label(node)
            if !text.isEmpty {
                labels.append(String(text.prefix(200)))
            } else if role == "AXStaticText", let value = string(node, kAXValueAttribute) {
                labels.append(String(value.prefix(200)))
            }
            if actions(node).contains(kAXPressAction as String), !text.isEmpty { break }
            current = attribute(node, kAXParentAttribute).map { $0 as! AXUIElement }
        }
        info["ok"] = true
        info["found"] = true
        info["labels"] = labels
        return info
    }

    func focusedElement() -> AXUIElement? {
        let system = AXUIElementCreateSystemWide()
        AXUIElementSetMessagingTimeout(system, 2)
        return attribute(system, kAXFocusedUIElementAttribute).map { $0 as! AXUIElement }
    }

    private func focusInfo() -> [String: Any] {
        let focused = focusedElement()
        return [
            "ok": true,
            "secureInput": IsSecureEventInputEnabled(),
            "focusedSecure": focused.map(isSecure) ?? false,
            "focusedRole": focused.flatMap { string($0, kAXRoleAttribute) } ?? "",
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

    // MARK: Apps and windows

    private func activate(_ request: AXRequest) -> [String: Any] {
        guard let name = request.app else { return fail("APP_NOT_FOUND", "Say which app.") }
        guard let app = findApp(name) else { return fail("APP_NOT_FOUND", "\(name) isn't open.") }
        if isCollabute(app) {
            return fail("COLLABUTE_WINDOW", "That's Collabute itself; Flow doesn't act on its own windows.")
        }
        let wanted = request.string("window")
        if !bringToFront(app, window: wanted), let wanted {
            return fail("WINDOW_NOT_FOUND", "\(app.localizedName ?? name) has no window called \"\(wanted)\". Its windows: \(windowTitles(of: app).joined(separator: ", "))")
        }
        return ["ok": true, "app": app.localizedName ?? name]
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

    /// Presses a menu bar item by its titles, e.g. ["File", "New Window"].
    private func menu(_ request: AXRequest) -> [String: Any] {
        let path = request.strings("path")
        guard !path.isEmpty else { return fail("INVALID_ARGS", "Say the menu path, e.g. File, New Window.") }
        guard let name = request.app, let app = findApp(name) else {
            return fail("APP_NOT_FOUND", "\(request.app ?? "That app") isn't open.")
        }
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
        func normalized(_ text: String) -> String {
            text.lowercased().replacingOccurrences(of: "…", with: "").replacingOccurrences(of: "...", with: "")
                .trimmingCharacters(in: .whitespaces)
        }
        var current = bar
        var pressed: [String] = []
        for wanted in path {
            let options = items(of: current).map { ($0, string($0, kAXTitleAttribute) ?? "") }.filter { !$0.1.isEmpty }
            let key = normalized(wanted)
            guard let match = options.first(where: { normalized($0.1) == key })
                ?? options.first(where: { normalized($0.1).hasPrefix(key) })
                ?? options.first(where: { normalized($0.1).contains(key) })
            else {
                let titles = options.map(\.1).prefix(40).joined(separator: ", ")
                return fail("ELEMENT_NOT_FOUND", "No menu item \"\(wanted)\"\(pressed.isEmpty ? "" : " under \(pressed.joined(separator: " > "))"). There is: \(titles)")
            }
            current = match.0
            pressed.append(match.1)
        }
        if let enabled = attribute(current, kAXEnabledAttribute) as? Bool, !enabled {
            return fail("FAILED", "\(pressed.joined(separator: " > ")) is greyed out right now.")
        }
        let result = AXUIElementPerformAction(current, kAXPressAction as CFString)
        guard result == .success else { return fail("PRESS_FAILED", "Couldn't press \(pressed.joined(separator: " > ")) (\(result.rawValue)).") }
        return ["ok": true, "pressed": pressed]
    }

    // MARK: Mouse

    private func point(_ request: AXRequest, _ x: String, _ y: String) -> CGPoint? {
        guard let px = request.double(x), let py = request.double(y), px.isFinite, py.isFinite else { return nil }
        return CGPoint(x: px, y: py)
    }

    private func click(_ request: AXRequest) -> [String: Any] {
        guard let at = point(request, "x", "y") else { return fail("INVALID_ARGS", "x and y are needed.") }
        let button: CGMouseButton = request.string("button") == "right" ? .right : .left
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

    private func key(_ request: AXRequest) -> [String: Any] {
        guard let code = request.int("keyCode"), (0...127).contains(code) else {
            return fail("INVALID_ARGS", "keyCode is needed.")
        }
        let flags = CGEventFlags(rawValue: UInt64(max(0, request.double("flags") ?? 0)))
        let times = max(1, min(request.int("repeat") ?? 1, 50))
        for _ in 0..<times {
            postKey(CGKeyCode(code), flags: flags)
            usleep(30_000)
        }
        return ["ok": true]
    }

    /// Types text as keyboard input into whatever has focus. Line breaks are
    /// Return and tabs are Tab, as if typed.
    private func typeText(_ request: AXRequest) -> [String: Any] {
        guard let raw = request.args["text"] as? String, !raw.isEmpty else { return fail("INVALID_ARGS", "Nothing to type.") }
        if let blocked = secureBlock() { return blocked }
        let text = raw.replacingOccurrences(of: "\r\n", with: "\n")
        let source = CGEventSource(stateID: .combinedSessionState)
        var chunk: [UniChar] = []
        func flush() {
            guard !chunk.isEmpty else { return }
            for keyDown in [true, false] {
                guard let event = CGEvent(keyboardEventSource: source, virtualKey: 0, keyDown: keyDown) else { continue }
                event.flags = []
                chunk.withUnsafeBufferPointer { event.keyboardSetUnicodeString(stringLength: $0.count, unicodeString: $0.baseAddress) }
                event.post(tap: .cgAnnotatedSessionEventTap)
            }
            chunk.removeAll()
            usleep(12_000)
        }
        for scalar in text.unicodeScalars {
            switch scalar {
            case "\n", "\r":
                flush()
                postKey(CGKeyCode(kVK_Return), flags: [])
                usleep(12_000)
            case "\t":
                flush()
                postKey(CGKeyCode(kVK_Tab), flags: [])
                usleep(12_000)
            default:
                chunk.append(contentsOf: String(scalar).utf16)
                if chunk.count >= 16 { flush() }
            }
        }
        flush()
        return ["ok": true, "typed": text.count]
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
                guard let found = findApp(name) else { return fail("APP_NOT_FOUND", "\(name) isn't open.") }
                target = found
            } else {
                target = frontApp()
            }
            guard let app = target else { return fail("APP_NOT_FOUND", "No app is in front.") }
            if isCollabute(app) {
                return fail("COLLABUTE_WINDOW", "That's Collabute itself; Flow doesn't look at its own windows.")
            }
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
                // Not the notch or Collabute's own windows.
                let mine = content.windows.filter { window in window.owningApplication.map { excluding.contains($0.processID) } ?? false }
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
