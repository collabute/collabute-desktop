import AppKit
import SwiftUI

/// Borderless panel pinned to the top centre of a screen. Click-through,
/// except over a card with buttons. It never takes focus, so the app you're
/// typing in keeps it.
final class NotchPanel: NSPanel {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}

/// Takes the first click, so a button works without focusing the panel.
final class NotchHostingView<Content: View>: NSHostingView<Content> {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

@MainActor
final class NotchController {
    /// Room for the largest state; everything outside the shape is transparent.
    static let canvas = CGSize(width: 640, height: 260)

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
        panel.contentView = NotchHostingView(rootView: NotchRootView(model: model))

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

    private func updateMouseCapture() {
        guard model.state.hasActions else {
            if !panel.ignoresMouseEvents { panel.ignoresMouseEvents = true }
            return
        }
        // shapeFrame is in SwiftUI's flipped coordinates, from the panel's top-left.
        let mouse = NSEvent.mouseLocation
        let origin = panel.frame
        let local = CGPoint(x: mouse.x - origin.minX, y: origin.maxY - mouse.y)
        let inside = model.shapeFrame.insetBy(dx: -2, dy: -2).contains(local)
        if panel.ignoresMouseEvents == inside { panel.ignoresMouseEvents = !inside }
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
