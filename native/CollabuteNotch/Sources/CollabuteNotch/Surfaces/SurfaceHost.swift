import AppKit
import SwiftUI

/// The frame every surface shares: the template, what Flow is doing about it,
/// where it came from, and its buttons. Buttons stay outside the scrolling
/// area, so a scrolled-away button can never be clicked by accident.
struct SurfaceHost: View {
    let surface: FlowSurface
    let changes: [Range<String.Index>]
    let state: NotchState
    let maxBodyHeight: CGFloat
    /// False for snapshots: ImageRenderer can't draw AppKit's scroll view.
    let scrolls: Bool
    let inset: CGFloat
    /// The words the helper draws itself, in the app's language.
    var strings: NotchStrings = .english

    private var accent: Color { SurfaceColor.accent(of: surface) }

    /// Nothing can be approved while Flow is changing it: what's on screen
    /// may be about to be replaced.
    private var actionsLive: Bool {
        surface.phase != .working && state.kind != .working
    }

    private var meaning: Color? {
        switch surface.accent {
        case .positive: return SurfaceColor.positive
        case .negative: return SurfaceColor.negative
        case .auto, .brand: return nil
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: SurfaceSpace.section) {
            // Cards scroll too: everything that would go out stays reachable,
            // and the buttons always stay on screen.
            SurfaceScroll(maxHeight: maxBodyHeight, scrolls: scrolls) { template }
            SurfaceVoiceLine(state: state, strings: strings)
            footer
        }
        .environment(\.layoutDirection, surface.isRightToLeft ? .rightToLeft : .leftToRight)
        .animation(NotchMotion.content, value: state)
    }

    @ViewBuilder
    private var template: some View {
        switch surface.content {
        case .letter(let letter):
            LetterSurface(letter: letter, surface: surface, changes: changes, accent: accent, strings: strings)
        case .receipt(let receipt):
            ReceiptSurface(receipt: receipt, accent: accent, inset: inset)
        case .ledger(let ledger):
            LedgerSurface(ledger: ledger, accent: accent, meaning: meaning)
        case .fallback:
            VStack(alignment: .leading, spacing: 4) {
                Text(surface.fallback.title).font(Notch.primary).lineLimit(2)
                if let detail = surface.fallback.detail, !detail.isEmpty {
                    Text(detail).font(Notch.secondary).foregroundStyle(Notch.dim).lineLimit(3)
                }
            }
        }
    }

    @ViewBuilder
    private var footer: some View {
        let actions = !actionsLive ? [] : surface.drawnActions.map {
            NotchAction(id: surface.clickId($0), label: $0.label, style: $0.style)
        }
        let warns = surface.phase == .expired || surface.phase == .failed
        if surface.source != nil || !actions.isEmpty || warns {
            // Side by side when it all fits; otherwise the source gets its own
            // full row, so wide buttons can't squeeze it into a tall column
            // that pushes them off the panel.
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .center, spacing: 12) {
                    footerText(warns: warns).fixedSize()
                    Spacer(minLength: 0)
                    if !actions.isEmpty { ActionRow(actions: actions).fixedSize() }
                }
                VStack(alignment: .leading, spacing: 8) {
                    footerText(warns: warns)
                    if !actions.isEmpty { ActionRow(actions: actions) }
                }
            }
            .frame(minHeight: 26)
        }
    }

    private func footerText(warns: Bool) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            if warns {
                Text(surface.fallback.title)
                    .font(.system(size: 12, weight: .medium))
                    .foregroundStyle(SurfaceColor.warning)
            }
            if let source = surface.source {
                // Wraps, never cuts: a source's host is how you judge it.
                Text(source.label)
                    .font(SurfaceType.meta)
                    .foregroundStyle(Notch.faint)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

/// What the user is saying, or what Flow is doing, while a surface stays up.
struct SurfaceVoiceLine: View {
    let state: NotchState
    var strings: NotchStrings = .english

    var body: some View {
        switch state.kind {
        case .agentListening:
            HStack(spacing: 8) {
                Image(systemName: "mic.fill").font(.system(size: 10, weight: .semibold)).foregroundStyle(Notch.cyan)
                Text(state.transcript?.isEmpty == false ? state.transcript! : strings.listening)
                    .font(SurfaceType.row)
                    .foregroundStyle(SurfaceColor.ink)
                    .lineLimit(2)
                    .truncationMode(.head)
                Spacer(minLength: 0)
            }
            .transition(.notchRow)
        case .working:
            HStack(spacing: 8) {
                Spinner().frame(width: 11, height: 11)
                Shimmer(text: state.status ?? strings.working)
                Spacer(minLength: 0)
            }
            .transition(.notchRow)
        default:
            EmptyView()
        }
    }
}

/// A surface's body: drawn plainly when it fits, which is nearly always, and
/// in a scroll view only when it doesn't. So the notch hugs what it shows from
/// the first frame, with no measuring pass, and snapshots match the app. The
/// foot fades only while there's more below it.
struct SurfaceScroll<Content: View>: View {
    let maxHeight: CGFloat
    let scrolls: Bool
    @ViewBuilder let content: () -> Content

    @EnvironmentObject private var model: NotchModel
    @State private var hidesMore = true

    var body: some View {
        CappedHeight(maxHeight: maxHeight) {
            ViewThatFits(in: .vertical) {
                content()
                if scrolls {
                    ScrollView(.vertical) {
                        content()
                            .background(ScrollPositionReader { remaining in
                                hidesMore = remaining > 1
                                model.surfaceHidesMore = hidesMore
                            })
                    }
                    .scrollIndicators(.never)
                    .frame(height: maxHeight)
                    .mask(fade(hidesMore: hidesMore))
                } else {
                    // ImageRenderer can't draw AppKit's scroll view.
                    CappedHeight(maxHeight: maxHeight) { content() }
                        .clipped()
                        .mask(fade(hidesMore: true))
                }
            }
        }
    }

    /// The bottom edge softens into the black instead of cutting a line off.
    private func fade(hidesMore: Bool) -> some View {
        LinearGradient(
            stops: [
                .init(color: .black, location: 0),
                .init(color: .black, location: hidesMore ? 0.9 : 1),
                .init(color: hidesMore ? .clear : .black, location: 1),
            ],
            startPoint: .top,
            endPoint: .bottom
        )
    }
}

/// How much is left below the enclosing scroll view's fold. Read from AppKit:
/// SwiftUI's geometry doesn't update while an NSScrollView scrolls.
private struct ScrollPositionReader: NSViewRepresentable {
    let onChange: (CGFloat) -> Void

    func makeNSView(context: Context) -> ReaderView {
        let view = ReaderView()
        view.onChange = onChange
        return view
    }

    func updateNSView(_ view: ReaderView, context: Context) {
        view.onChange = onChange
    }

    final class ReaderView: NSView {
        var onChange: ((CGFloat) -> Void)?
        private var observer: NSObjectProtocol?

        override func viewDidMoveToWindow() {
            super.viewDidMoveToWindow()
            if let observer { NotificationCenter.default.removeObserver(observer) }
            observer = nil
            guard window != nil, let scroll = enclosingScrollView else { return }
            let clip = scroll.contentView
            clip.postsBoundsChangedNotifications = true
            observer = NotificationCenter.default.addObserver(
                forName: NSView.boundsDidChangeNotification,
                object: clip,
                queue: .main
            ) { [weak self, weak scroll] _ in
                guard let scroll else { return }
                let height = scroll.documentView?.frame.height ?? 0
                let remaining = height - scroll.contentView.bounds.maxY
                MainActor.assumeIsolated { self?.onChange?(remaining) }
            }
        }

        deinit {
            if let observer { NotificationCenter.default.removeObserver(observer) }
        }
    }
}

/// The template's mark, for the left ear while nothing else is going on.
struct SurfaceGlyph: View {
    let surface: FlowSurface

    private var symbol: String {
        switch surface.content {
        case .letter: return "envelope.fill"
        case .receipt: return "bag.fill"
        case .ledger: return "chart.bar.fill"
        case .fallback: return "text.bubble.fill"
        }
    }

    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: 12, weight: .semibold))
            .foregroundStyle(SurfaceColor.accent(of: surface))
            .frame(width: 16, height: 16)
    }
}

/// Light rising from the shape's bottom edge in the surface's own colour.
struct SurfaceAmbient: View {
    let tint: Color

    var body: some View {
        EllipticalGradient(
            colors: [tint.opacity(0.13), tint.opacity(0.03), .clear],
            center: .bottom,
            startRadiusFraction: 0,
            endRadiusFraction: 0.72
        )
        .allowsHitTesting(false)
    }
}

/// Flow's mark in the left ear is a second way to close: a clear target laid
/// over whatever the ear is showing, lit under the pointer.
struct SurfaceFlowMark: View {
    @EnvironmentObject private var model: NotchModel
    let surface: FlowSurface

    var body: some View {
        Circle()
            .fill(Color.white.opacity(model.hoveredAction == surface.flowMarkId ? 0.16 : 0))
            .frame(width: 26, height: 26)
            .animation(.easeOut(duration: 0.12), value: model.hoveredAction)
            .contentShape(Rectangle())
            .notchClickTarget(surface.flowMarkId)
            .offset(x: -5)
            .accessibilityLabel("Close")
            .accessibilityAddTraits(.isButton)
    }
}

/// The small close button in the corner of a surface.
struct SurfaceCloseButton: View {
    let surface: FlowSurface

    var body: some View {
        NotchPill(id: surface.dismissId, primary: false) {
            Image(systemName: "xmark")
                .font(.system(size: 8.5, weight: .bold))
                .frame(width: 20, height: 20)
        }
        .accessibilityLabel("Close")
    }
}
