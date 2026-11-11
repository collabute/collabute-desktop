import AppKit
import SwiftUI

/// Borderless panel at the top centre of a screen, at the screen's top edge
/// with a notch and below the menu bar without one. Click-through,
/// except over a card with buttons. It never takes focus, so the app you're
/// typing in keeps it.
final class NotchPanel: NSPanel {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}

/// Takes the first click without focusing the panel, and hands mouse-down
/// and mouse-up to `onMouse` as top-left points; NotchController matches
/// them against the click targets.
final class NotchHostingView<Content: View>: NSHostingView<Content> {
    var onMouse: ((_ down: Bool, _ point: CGPoint) -> Void)?

    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

    override func mouseDown(with event: NSEvent) {
        onMouse?(true, topLeftPoint(event))
    }

    override func mouseUp(with event: NSEvent) {
        onMouse?(false, topLeftPoint(event))
    }

    private func topLeftPoint(_ event: NSEvent) -> CGPoint {
        let point = convert(event.locationInWindow, from: nil)
        return isFlipped ? point : CGPoint(x: point.x, y: bounds.height - point.y)
    }
}

@MainActor
final class NotchController {
    /// Room for the largest state; everything outside the shape is transparent.
    static let canvas = CGSize(width: 640, height: 720)
    /// Kept clear under the panel on a short screen.
    static let screenMargin: CGFloat = 40

    let model = NotchModel()
    private let panel: NotchPanel
    private var screen: NSScreen?
    private let indicator = JobsStatusItem()
    /// `--screen <index>` pins the notch to one display (debugging, screenshots).
    private let pinnedScreen: Int? = {
        let args = CommandLine.arguments
        guard let i = args.firstIndex(of: "--screen"), i + 1 < args.count else { return nil }
        return Int(args[i + 1])
    }()

    init() {
        panel = NotchPanel(
            contentRect: CGRect(origin: .zero, size: Self.canvas),
            styleMask: [.borderless, .nonactivatingPanel],
            backing: .buffered,
            defer: false
        )
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = false
        panel.ignoresMouseEvents = true
        panel.isMovable = false
        panel.hidesOnDeactivate = false
        // Above the menu bar, so the shape can grow out of the notch.
        panel.level = .statusBar
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
        let host = NotchHostingView(rootView: NotchRootView(model: model))
        host.onMouse = { [weak self] down, point in
            MainActor.assumeIsolated { self?.handleMouse(down: down, at: point) }
        }
        // The panel's size is ours: tall content must never stretch the window.
        host.sizingOptions = []
        panel.contentView = host

        model.onWake = { [weak self] in self?.followMouse() }
        model.onJobsChanged = { [weak self] in self?.refreshIndicator() }
        indicator.onClick = { [weak self] screen in self?.toggleTray(on: screen) }
        NotificationCenter.default.addObserver(
            forName: NSApplication.didChangeScreenParametersNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            MainActor.assumeIsolated { self?.screensChanged() }
        }
        // The tray opened from the menu bar closes on a click anywhere else.
        // Clicks on the panel or the indicator don't come through here.
        clickMonitor = NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown]) { [weak self] _ in
            MainActor.assumeIsolated {
                if self?.model.trayPinned == true { self?.model.setTrayOpen(false) }
            }
        }

        place(on: pinned ?? NSScreen.main)
        panel.orderFrontRegardless()

        // The panel is much bigger than the shape. It only takes the mouse
        // while a card has buttons and the pointer is over the shape.
        hitTimer = Timer.scheduledTimer(withTimeInterval: 1.0 / 20, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.updateMouseCapture() }
        }
    }

    private var hitTimer: Timer?
    private var clickMonitor: Any?

    /// When the pointer entered or left the shape, for the tray's hover delays.
    private var hoverChangedAt = Date.distantPast
    private var pointerInside = false

    /// Clicks at a top-left panel point through the panel's own event
    /// dispatch, for the self-test. The real pointer doesn't move.
    func sendTestClick(at point: CGPoint) {
        panel.ignoresMouseEvents = false
        let location = CGPoint(x: point.x, y: panel.frame.height - point.y)
        for type in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
            if let event = NSEvent.mouseEvent(
                with: type,
                location: location,
                modifierFlags: [],
                timestamp: ProcessInfo.processInfo.systemUptime,
                windowNumber: panel.windowNumber,
                context: nil,
                eventNumber: 0,
                clickCount: 1,
                pressure: 1
            ) {
                panel.sendEvent(event)
            }
        }
    }

    /// Moves the panel so the shape sits under the pointer, for the real
    /// scroll self-test only. The pointer stays put and the card jumps to it,
    /// which the user sees. Nothing in normal use may call this.
    func placeShapeUnderPointer() {
        let mouse = NSEvent.mouseLocation
        let shape = model.shapeFrame
        let frame = panel.frame
        panel.setFrameOrigin(CGPoint(
            x: mouse.x - shape.midX,
            y: mouse.y - (frame.height - shape.midY)
        ))
    }

    /// The scroll view inside the panel, if SwiftUI made one.
    var scrollView: NSScrollView? {
        func find(_ view: NSView) -> NSScrollView? {
            if let scroll = view as? NSScrollView { return scroll }
            for child in view.subviews {
                if let found = find(child) { return found }
            }
            return nil
        }
        return panel.contentView.flatMap(find)
    }

    /// The menu bar indicator's click, for the self-test.
    func clickIndicator() {
        toggleTray(on: nil)
    }

    /// A click lands on whichever target it went down and came up on.
    func handleMouse(down: Bool, at point: CGPoint) {
        let target = clickTarget(at: point, in: model.actionFrames)
        if down {
            model.pressedAction = target
            return
        }
        let pressed = model.pressedAction
        model.pressedAction = nil
        guard let pressed, pressed == target else { return }
        if let report = model.surface?.closingReport(for: pressed) {
            model.closeSurface()
            Outbound.send(["type": "action", "id": report])
        } else {
            Outbound.send(["type": "action", "id": pressed])
        }
    }

    /// The pointer in the panel's top-left coordinates.
    private func pointerInPanel() -> CGPoint {
        let mouse = NSEvent.mouseLocation
        let frame = panel.frame
        return CGPoint(x: mouse.x - frame.minX, y: frame.maxY - mouse.y)
    }

    private var showingHand = false

    /// Hand cursor and hover highlight over a target. The panel never becomes
    /// key, so cursor rects don't apply; set the cursor while hovering.
    private func updateHover(inside: Bool, at point: CGPoint) {
        let hovered = inside ? clickTarget(at: point, in: model.actionFrames) : nil
        if model.hoveredAction != hovered { model.hoveredAction = hovered }
        if hovered != nil {
            NSCursor.pointingHand.set()
            showingHand = true
        } else if showingHand {
            NSCursor.arrow.set()
            showingHand = false
        }
    }

    private func updateMouseCapture() {
        // Without a notch there's nothing to hover at rest: the tray only
        // opens from the menu bar.
        let hasJobs = model.state.kind == .idle && !model.jobs.isEmpty
            && (model.geometry.isHardware || model.trayPinned)
            && model.surface == nil
        guard model.state.hasActions || hasJobs || model.showsSurface else {
            if !panel.ignoresMouseEvents { panel.ignoresMouseEvents = true }
            pointerInside = false
            model.setTrayOpen(false)
            updateHover(inside: false, at: .zero)
            return
        }
        // shapeFrame is in SwiftUI's flipped coordinates, from the panel's top-left.
        let local = pointerInPanel()
        let inside = model.shapeFrame.insetBy(dx: -2, dy: -2).contains(local)
        if panel.ignoresMouseEvents == inside { panel.ignoresMouseEvents = !inside }
        updateHover(inside: inside, at: local)

        guard hasJobs, !model.trayPinned else { return }
        if inside != pointerInside {
            pointerInside = inside
            hoverChangedAt = Date()
        }
        // Open after resting 150ms on the notch; close 350ms after leaving it,
        // so a quick pass over the menu bar doesn't flash the tray.
        let held = Date().timeIntervalSince(hoverChangedAt)
        if inside && held >= 0.15 { model.setTrayOpen(true) }
        if !inside && held >= 0.35 { model.setTrayOpen(false) }
    }

    var geometry: NotchGeometry { model.geometry }

    private var pinned: NSScreen? {
        guard let index = pinnedScreen, NSScreen.screens.indices.contains(index) else { return nil }
        return NSScreen.screens[index]
    }

    /// Moves to the screen under the pointer when the notch wakes up.
    private func followMouse() {
        if let pinned {
            if pinned.displayID != screen?.displayID { place(on: pinned) }
            return
        }
        let mouse = NSEvent.mouseLocation
        let target = NSScreen.screens.first { NSMouseInRect(mouse, $0.frame, false) } ?? NSScreen.main
        if target?.displayID != screen?.displayID { place(on: target) }
    }

    /// A display came or went. The old NSScreen can be gone, or still answer
    /// with the size of a display that left, so look the screen up again.
    private func screensChanged() {
        let id = screen?.displayID
        place(on: pinned ?? NSScreen.screens.first { $0.displayID == id } ?? NSScreen.main)
        refreshIndicator()
    }

    private func toggleTray(on target: NSScreen?) {
        // Only a tray that will open may move the panel: a live card stays
        // on the screen it's on.
        if !model.trayPinned && model.canOpenTray { place(on: pinned ?? target ?? NSScreen.main) }
        model.toggleTray()
    }

    /// Any screen without a notch can't show jobs at rest, and the menu bar
    /// reaches every screen, so one such screen is enough to need it.
    private func refreshIndicator() {
        indicator.show(JobsIndicator.make(
            jobs: model.jobs,
            runningJobs: model.runningJobs,
            hasScreenWithoutNotch: NSScreen.screens.contains { !Self.geometry(for: $0).isHardware }
        ))
    }

    private func place(on target: NSScreen?) {
        guard let target else { return }
        screen = target
        let geometry = Self.geometry(for: target)
        model.geometry = geometry
        let top = geometry.isHardware ? target.frame.maxY : target.visibleFrame.maxY
        let size = Self.canvasSize(screenHeight: top - target.visibleFrame.minY)
        model.availableHeight = size.height - geometry.height
        panel.setFrame(
            CGRect(x: target.frame.midX - size.width / 2, y: top - size.height, width: size.width, height: size.height),
            display: true
        )
    }

    /// The canvas on this screen: a short display gets a shorter panel.
    static func canvasSize(screenHeight: CGFloat) -> CGSize {
        CGSize(width: canvas.width, height: min(canvas.height, max(0, screenHeight - screenMargin)))
    }

    static func geometry(for screen: NSScreen) -> NotchGeometry {
        let top = screen.safeAreaInsets.top
        if top > 0, let left = screen.auxiliaryTopLeftArea, let right = screen.auxiliaryTopRightArea {
            return NotchGeometry(
                width: screen.frame.width - left.width - right.width,
                height: top,
                isHardware: true
            )
        }
        return .fallback
    }
}

private extension NSScreen {
    var displayID: CGDirectDisplayID? {
        deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? CGDirectDisplayID
    }
}
