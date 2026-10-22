import AppKit
import SwiftUI

/// Borderless, click-through panel pinned to the top centre of a screen.
/// It never takes focus, so the app you're typing in keeps it.
final class NotchPanel: NSPanel {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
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
        panel.contentView = NSHostingView(rootView: NotchRootView(model: model))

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
