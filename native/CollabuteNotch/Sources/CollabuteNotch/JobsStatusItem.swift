import AppKit

/// What the menu bar shows for background jobs. Pure, so it can be unit tested.
struct JobsIndicator: Equatable {
    var active: Int
    var needsYou: Bool

    /// Nil when there's nothing to show: no active job, or every screen has a
    /// notch to show jobs on. Finished jobs don't keep it around.
    static func make(jobs: [JobItem], runningJobs: Int, hasScreenWithoutNotch: Bool) -> JobsIndicator? {
        let active = max(runningJobs, jobs.filter(\.isActive).count)
        guard hasScreenWithoutNotch, active > 0 else { return nil }
        return JobsIndicator(active: active, needsYou: jobs.contains { $0.status == .needsYou })
    }

    var label: String {
        if needsYou { return "A Collabute job needs you" }
        return active == 1 ? "1 Collabute job running" : "\(active) Collabute jobs running"
    }
}

/// The small menu bar item for screens without a notch. Clicking it opens the
/// job tray.
@MainActor
final class JobsStatusItem: NSObject {
    var onClick: ((NSScreen?) -> Void)?

    private var item: NSStatusItem?
    private var shown: JobsIndicator?

    func show(_ indicator: JobsIndicator?) {
        guard indicator != shown else { return }
        shown = indicator
        guard let indicator else {
            if let item { NSStatusBar.system.removeStatusItem(item) }
            item = nil
            return
        }
        let item = self.item ?? makeItem()
        self.item = item
        guard let button = item.button else { return }
        let symbol = indicator.needsYou ? "exclamationmark.circle.fill" : "circle.dashed"
        button.image = NSImage(systemSymbolName: symbol, accessibilityDescription: indicator.label)
        button.contentTintColor = indicator.needsYou ? .systemOrange : nil
        button.title = "\(indicator.active)"
        button.toolTip = indicator.label
        button.setAccessibilityLabel(indicator.label)
    }

    private func makeItem() -> NSStatusItem {
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        item.button?.imagePosition = .imageLeading
        item.button?.font = .monospacedDigitSystemFont(ofSize: 12, weight: .medium)
        item.button?.target = self
        item.button?.action = #selector(clicked(_:))
        return item
    }

    @objc private func clicked(_ sender: NSStatusBarButton) {
        // The screen under the pointer is the one whose menu bar was clicked.
        let mouse = NSEvent.mouseLocation
        onClick?(NSScreen.screens.first { NSMouseInRect(mouse, $0.frame, false) } ?? sender.window?.screen)
    }
}
