import AppKit
import SwiftUI

/// The frame every surface shares: the template, what Flow is doing about it,
/// where it came from, and its buttons. Buttons stay outside the scrolling
/// area, so a scrolled-away button can never be clicked by accident.
struct SurfaceHost: View {
    let surface: FlowSurface
    let previous: FlowSurface?
    let state: NotchState
    let maxBodyHeight: CGFloat
    /// False for snapshots: ImageRenderer can't draw AppKit's scroll view.
    let scrolls: Bool
    let inset: CGFloat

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
            if surface.size == .sheet {
                SurfaceScroll(maxHeight: maxBodyHeight, scrolls: scrolls) { template }
            } else {
                template
            }
            SurfaceVoiceLine(state: state)
            footer
        }
        .environment(\.layoutDirection, surface.isRightToLeft ? .rightToLeft : .leftToRight)
        .animation(NotchMotion.content, value: state)
    }

    @ViewBuilder
    private var template: some View {
        switch surface.content {
        case .letter(let letter):
            LetterSurface(letter: letter, surface: surface, previousBody: previousBody, accent: accent)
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

    private var previousBody: String? {
        if case .letter(let letter)? = previous?.content { return letter.body }
        return nil
    }

    @ViewBuilder
    private var footer: some View {
        let actions = !actionsLive ? [] : surface.actions.map {
            NotchAction(id: surface.clickId($0), label: $0.label, style: $0.style)
        }
        if surface.source != nil || !actions.isEmpty || surface.phase == .expired {
            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 1) {
                    if surface.phase == .expired {
                        Text(surface.fallback.title)
                            .font(.system(size: 12, weight: .medium))
                            .foregroundStyle(SurfaceColor.warning)
                            .lineLimit(1)
                    }
                    if let source = surface.source {
                        Text(source.label)
                            .font(SurfaceType.meta)
                            .foregroundStyle(Notch.faint)
                            .lineLimit(1)
                            .truncationMode(.middle)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if !actions.isEmpty {
                    // A button never truncates: it may carry the real host.
                    ActionRow(actions: actions).fixedSize().layoutPriority(1)
                }
            }
            .frame(minHeight: 26)
        }
    }
}

/// What the user is saying, or what Flow is doing, while a surface stays up.
struct SurfaceVoiceLine: View {
    let state: NotchState

    var body: some View {
        switch state.kind {
        case .agentListening:
            HStack(spacing: 8) {
                Image(systemName: "mic.fill").font(.system(size: 10, weight: .semibold)).foregroundStyle(Notch.cyan)
                Text(state.transcript?.isEmpty == false ? state.transcript! : "Listening…")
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
                Shimmer(text: state.status ?? "Working…")
                Spacer(minLength: 0)
            }
            .transition(.notchRow)
        default:
            EmptyView()
        }
    }
}

/// Scrolls a sheet's body once it outgrows the room there is, and sizes
/// itself to the content until then, so the notch still hugs what it shows.
/// The foot fades only while there's more below it.
struct SurfaceScroll<Content: View>: View {
    let maxHeight: CGFloat
    let scrolls: Bool
    @ViewBuilder let content: () -> Content

    @EnvironmentObject private var model: NotchModel
    @State private var contentHeight: CGFloat = 0
    @State private var scrolled: CGFloat = 0

    var body: some View {
        if scrolls {
            ScrollView(.vertical) {
                content()
                    .background(
                        GeometryReader { geo in
                            Color.clear.preference(key: SurfaceContentHeightKey.self, value: geo.size.height)
                        }
                    )
                    .background(ScrollPositionReader { scrolled = $0 })
            }
            .scrollIndicators(.never)
            .frame(height: min(max(contentHeight, 1), maxHeight))
            .mask(fade(hidesMore: hidesMore))
            .onChange(of: hidesMore) { model.surfaceHidesMore = $0 }
            .onPreferenceChange(SurfaceContentHeightKey.self) { height in
                MainActor.assumeIsolated { contentHeight = height }
            }
        } else {
            // Snapshots have no second layout pass to measure with, so the
            // layout itself picks: the whole thing if it fits, else the fade.
            CappedHeight(maxHeight: maxHeight) {
                ViewThatFits(in: .vertical) {
                    content()
                    CappedHeight(maxHeight: maxHeight) { content() }
                        .clipped()
                        .mask(fade(hidesMore: true))
                }
            }
        }
    }

    private var hidesMore: Bool { contentHeight - scrolled > maxHeight + 1 }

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

private struct SurfaceContentHeightKey: PreferenceKey {
    static let defaultValue: CGFloat = 0
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = max(value, nextValue()) }
}

/// How far the enclosing scroll view has moved. Read from AppKit: SwiftUI's
/// geometry doesn't update while an NSScrollView scrolls.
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
            guard window != nil, let clip = enclosingScrollView?.contentView else { return }
            clip.postsBoundsChangedNotifications = true
            observer = NotificationCenter.default.addObserver(
                forName: NSView.boundsDidChangeNotification,
                object: clip,
                queue: .main
            ) { [weak self, weak clip] _ in
                guard let clip else { return }
                let offset = clip.bounds.origin.y
                MainActor.assumeIsolated { self?.onChange?(offset) }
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
            .offset(x: -5)
            .animation(.easeOut(duration: 0.12), value: model.hoveredAction)
            .contentShape(Rectangle())
            .notchClickTarget(surface.flowMarkId)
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
