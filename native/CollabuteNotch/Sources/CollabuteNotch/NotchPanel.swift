import AppKit
import SwiftUI

/// Borderless panel pinned to the top centre of a screen. Click-through,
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
    static let canvas = CGSize(width: 640, height: 340)

    let model = NotchModel()
    private let panel: NotchPanel
    private var screen: NSScreen?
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
        panel.contentView = host

        model.onWake = { [weak self] in self?.followMouse() }
        NotificationCenter.default.addObserver(
            forName: NSApplication.didChangeScreenParametersNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            MainActor.assumeIsolated { self?.place(on: self?.screen ?? NSScreen.main) }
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

    /// A click lands on whichever target it went down and came up on.
    func handleMouse(down: Bool, at point: CGPoint) {
        let target = clickTarget(at: point, in: model.actionFrames)
        if down {
            model.pressedAction = target
            return
        }
        let pressed = model.pressedAction
        model.pressedAction = nil
        if let pressed, pressed == target {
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
        let hasJobs = model.state.kind == .idle && !model.jobs.isEmpty
        guard model.state.hasActions || hasJobs else {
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

        guard hasJobs else { return }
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
            if pinned != screen { place(on: pinned) }
            return
        }
        let mouse = NSEvent.mouseLocation
        let target = NSScreen.screens.first { NSMouseInRect(mouse, $0.frame, false) } ?? NSScreen.main
        if target != screen { place(on: target) }
    }

    private func place(on target: NSScreen?) {
        guard let target else { return }
        screen = target
        model.geometry = Self.geometry(for: target)
        let size = Self.canvas
        panel.setFrame(
            CGRect(x: target.frame.midX - size.width / 2, y: target.frame.maxY - size.height, width: size.width, height: size.height),
            display: true
        )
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
        let menuBar = screen.frame.maxY - screen.visibleFrame.maxY
        return NotchGeometry(width: NotchGeometry.fallback.width, height: max(24, menuBar), isHardware: false)
    }
}
